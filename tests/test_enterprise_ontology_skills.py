import json
from io import BytesIO
from uuid import uuid4
from zipfile import ZipFile

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

import app.models.registry  # noqa: F401
from app.api.v1 import get_router
from app.api.v1.knowledge_graph import enterprise_ontology
from app.infrastructure.config import settings
from app.infrastructure.database.connection import get_db
from app.models.identity.workspaces import TenantMember
from app.models.knowledge_graph.enterprise_ontology import EnterpriseOntology, EnterpriseOntologyVersion
from app.rag.kg.enterprise_ontology.proposal import OntologyProposal

BASE = "/api/v1/kg/ontologies"


@pytest.fixture
def ontology_api(monkeypatch):
    monkeypatch.setattr(settings, "AUTH_MODE", "header")
    monkeypatch.setattr(settings, "LOCAL_DEV_TENANT_BOOTSTRAP_ENABLED", False)
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    for model in (TenantMember, EnterpriseOntology, EnterpriseOntologyVersion):
        model.__table__.create(engine)
    tenant_id = uuid4()
    with Session(engine) as db:
        db.add_all(
            [
                TenantMember(tenant_id=tenant_id, user_id="reviewer", role="viewer"),
                TenantMember(tenant_id=tenant_id, user_id="editor", role="owner"),
            ]
        )
        db.commit()

    def get_test_db():
        with Session(engine) as db:
            yield db

    app = FastAPI()
    app.include_router(get_router(), prefix="/api/v1")
    app.dependency_overrides[get_db] = get_test_db
    with TestClient(app, headers={"X-Tenant-ID": str(tenant_id), "X-User-ID": "reviewer"}) as client:
        yield client, engine, tenant_id
    engine.dispose()


def definition(ontology, object_type, capability, *, rich=False):
    result = {
        "schema_version": 1,
        "ontology": ontology,
        "object_types": {
            object_type: {
                "label": "测试对象",
                "key": ["serial", "id"],
                "properties": {"id": "string", "serial": "string", "status": {"type": "string", "enum": ["ACTIVE"]}},
            }
        },
        "bindings": [
            {
                "object_type": object_type,
                "role": "primary",
                "asset_id": "mysql://user:db_password@private.example/service",
                "identity_columns": ["physical_serial", "physical_id"],
                "columns": {"id": "physical_id", "serial": "physical_serial", "status": "physical_status"},
                "edo_binding": {
                    "table": "业务台账",
                    "endpoint": "private_endpoint",
                    "ontology_id": "remote_ontology",
                    "working_revision": 4,
                },
            }
        ],
        "metrics": {capability: {"object_type": object_type, "aggregate": "count", "property": "id", "unit": "条"}},
    }
    if rich:
        result["relations"] = {
            "related": {"from": object_type, "to": object_type, "cardinality": "one_to_many"},
        }
        result["rules"] = {
            f"{object_type}_active": {
                "object_type": object_type,
                "conditions": [{"property": "status", "operator": "eq", "value": "ACTIVE"}],
            }
        }
        result["functions"] = {f"{object_type}_calculate": {"metric": capability}}
    return result


def read_files(result):
    assert result.status_code == 200, result.text
    package = result.json()
    paths = [file["path"] for file in package["files"]]
    assert paths == sorted(set(paths))
    assert package["summary"]["file_count"] == len(paths)
    assert package["data_included"] is False
    files = {file["path"]: file["content"] for file in package["files"]}
    manifest = json.loads(files["manifest.json"])
    assert manifest["files"] == paths
    assert manifest["data_included"] is False
    return package, files


def assert_zip(client, path, files, filename):
    first = client.get(path + "/download")
    assert first.status_code == 200, first.text
    assert first.headers["content-type"] == "application/zip"
    assert first.headers["content-disposition"] == f"attachment; filename*=UTF-8''{filename}"
    with ZipFile(BytesIO(first.content)) as archive:
        assert archive.namelist() == list(files)
        assert {name: archive.read(name).decode("utf-8") for name in archive.namelist()} == files
    assert client.get(path + "/download").content == first.content


def test_question_packages_use_published_definitions_and_safe_binding_summaries(ontology_api):
    client, engine, tenant_id = ontology_api
    first, second = uuid4(), uuid4()
    v1, v2, other = uuid4(), uuid4(), uuid4()
    definitions = [
        definition("service", "equipment", "equipment_count", rich=True),
        definition("service", "ticket", "ticket_count"),
        definition("sales", "customer", "customer_count", rich=True),
    ]
    with Session(engine) as db:
        db.add_all(
            [
                EnterpriseOntology(id=first, tenant_id=tenant_id, code="service", draft=definitions[1], created_by="a"),
                EnterpriseOntology(id=second, tenant_id=tenant_id, code="sales", draft=definitions[2], created_by="a"),
            ]
        )
        db.flush()
        for ontology_id, version_id, number, published in zip(
            (first, first, second), (v1, v2, other), (1, 2, 1), definitions, strict=True
        ):
            db.add(
                EnterpriseOntologyVersion(
                    id=version_id,
                    ontology_id=ontology_id,
                    number=number,
                    draft_revision=number,
                    definition=published,
                    created_by="a",
                )
            )
        db.commit()

    for workspace, version_id, number, obj, metric, rich in (
        (first, v1, 1, "equipment", "equipment_count", True),
        (first, v2, 2, "ticket", "ticket_count", False),
        (second, other, 1, "customer", "customer_count", True),
    ):
        prefix = f"{BASE}/{workspace}/versions/{version_id}"
        path = prefix + "/skill"
        response = client.get(path, headers={"X-EDO-Authorization": "Bearer caller_secret"})
        package, files = read_files(response)
        assert package["kind"] == "question"
        assert package["ontology_id"] == str(workspace)
        assert package["version_id"] == str(version_id)
        assert package["version_number"] == number
        manifest = json.loads(files["manifest.json"])
        assert manifest["version_id"] == str(version_id)
        assert manifest["version_number"] == number
        assert f"{prefix}/ask`" in files["SKILL.md"]
        assert f"{prefix}/ask/knowledge`" in files["SKILL.md"]
        assert f"版本 {number}" in files["SKILL.md"]
        object_doc = files[f"references/objects/{obj}.md"]
        assert object_doc.index("`serial`") < object_doc.index("`id`")
        assert "ACTIVE" in object_doc and "业务台账" in object_doc and "EDO 版本 4" in object_doc
        assert metric in files["references/metrics.md"]
        for optional in ("references/relations/related.md", "references/rules.md", "references/functions.md"):
            assert (optional in files) is rich
        if rich:
            assert f"{obj}_active" in files["references/rules.md"]
            assert f"{obj}_calculate" in files["references/functions.md"]
            assert metric in files["references/functions.md"]
        assert all(name in files["references/index.md"] for name in files)
        for hidden in (
            "db_password",
            "mysql://",
            "private.example",
            "private_endpoint",
            "remote_ontology",
            "caller_secret",
        ):
            assert hidden not in response.text
        assert_zip(client, path, files, f"{package['ontology']}-v{number}-question-skill.zip")

    for suffix in ("", "/download"):
        assert client.get(f"{BASE}/{first}/versions/{other}/skill{suffix}").status_code == 404
        assert client.get(f"{BASE}/{uuid4()}/versions/{other}/skill{suffix}").status_code == 404
        assert (
            client.get(f"{BASE}/{first}/versions/{v1}/skill{suffix}", headers={"X-User-ID": "outsider"}).status_code
            == 403
        )


def test_generation_package_and_suggestion_share_the_actual_instruction(ontology_api, monkeypatch):
    client, _, _ = ontology_api
    path = BASE + "/skills/generation"
    package, files = read_files(client.get(path))
    assert package["kind"] == "generation"
    assert package["version_id"] is None
    assert set(files) == {"SKILL.md", "schema/ontology_proposal.schema.json", "manifest.json"}
    assert json.loads(files["schema/ontology_proposal.schema.json"]) == OntologyProposal.model_json_schema(
        by_alias=True
    )
    assert_zip(client, path, files, "ontology-generation-skill.zip")
    for suffix in ("", "/download"):
        assert client.get(path + suffix, headers={"X-User-ID": "outsider"}).status_code == 403

    class Model:
        async def chat_with_schema(self, messages, *, response_schema, temperature):
            assert messages[0].content == files["SKILL.md"]
            assert response_schema == json.loads(files["schema/ontology_proposal.schema.json"])
            return {"object_types": {"equipment": {"key": ["id"], "properties": {"id": "string"}}}}

        async def aclose(self):
            pass

    async def make_llm():
        return Model()

    monkeypatch.setattr(enterprise_ontology, "create_llm_client", make_llm)
    monkeypatch.setattr(enterprise_ontology, "get_dataset", lambda *_args: object())
    monkeypatch.setattr(enterprise_ontology, "assert_dataset_readable", lambda *_args, **_kwargs: None)
    monkeypatch.setattr("app.rag.kg.enterprise_ontology.suggestions.list_ontology_assets", lambda *_args, **_kwargs: [])
    result = client.post(
        BASE + "/suggest",
        json={"dataset_id": str(uuid4()), "ontology": "service", "sample": "设备编号"},
        headers={"X-User-ID": "editor"},
    )
    assert result.status_code == 200, result.text
