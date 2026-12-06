"""Build self-contained, data-free ontology Skill packages."""

import json
from collections import defaultdict
from dataclasses import dataclass
from functools import cache
from io import BytesIO
from pathlib import Path
from typing import Literal
from uuid import UUID
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from app.models.knowledge_graph.enterprise_ontology import EnterpriseOntology, EnterpriseOntologyVersion
from app.rag.kg.enterprise_ontology.definition import ObjectBinding, ObjectDefinition, OntologyDefinition
from app.rag.kg.enterprise_ontology.proposal import OntologyProposal

_GENERATION_SKILL = Path(__file__).with_name("builtin_skills") / "ontology_generation" / "SKILL.md"
_RUNTIME_ROOT = "/api/v1/kg/ontologies"


@dataclass(frozen=True, slots=True)
class SkillFile:
    path: str
    content: str


@dataclass(frozen=True, slots=True)
class SkillSummary:
    file_count: int
    object_count: int = 0
    relation_count: int = 0
    metric_count: int = 0
    rule_count: int = 0
    function_count: int = 0


@dataclass(frozen=True, slots=True)
class OntologySkillPackage:
    skill_name: str
    kind: Literal["question", "generation"]
    title: str
    summary: SkillSummary
    files: tuple[SkillFile, ...]
    ontology_id: UUID | None = None
    ontology: str | None = None
    version_id: UUID | None = None
    version_number: int | None = None
    data_included: Literal[False] = False

    @property
    def filename(self) -> str:
        if self.kind == "generation":
            return "ontology-generation-skill.zip"
        return f"{self.ontology}-v{self.version_number}-question-skill.zip"


@cache
def generation_skill_system_prompt() -> str:
    return _GENERATION_SKILL.read_text(encoding="utf-8")


def build_generation_skill_package() -> OntologySkillPackage:
    files = {
        "SKILL.md": generation_skill_system_prompt(),
        "schema/ontology_proposal.schema.json": _json(OntologyProposal.model_json_schema(by_alias=True)),
    }
    return OntologySkillPackage(
        skill_name="ontology-generation",
        kind="generation",
        title="生成本体 Skill",
        summary=SkillSummary(file_count=len(files) + 1),
        files=_with_manifest(files, "ontology-generation", "generation"),
    )


def build_question_skill_package(
    workspace: EnterpriseOntology, version: EnterpriseOntologyVersion
) -> OntologySkillPackage:
    definition = OntologyDefinition.model_validate(version.definition)
    base = f"{_RUNTIME_ROOT}/{workspace.id}/versions/{version.id}"
    files = {
        "SKILL.md": _question_instructions(definition, workspace, version, base),
        **_reference_files(definition),
    }
    files["references/index.md"] = _reference_index(definition, version.number, files)
    metadata = {
        "ontology_id": workspace.id,
        "ontology": definition.ontology,
        "version_id": version.id,
        "version_number": version.number,
    }
    return OntologySkillPackage(
        skill_name="ontology-question",
        kind="question",
        title="问数 Skill",
        summary=SkillSummary(
            file_count=len(files) + 1,
            object_count=len(definition.object_types),
            relation_count=len(definition.relations),
            metric_count=len(definition.metrics),
            rule_count=len(definition.rules),
            function_count=len(definition.functions),
        ),
        files=_with_manifest(files, "ontology-question", "question", **metadata),
        **metadata,
    )


def render_skill_zip(package: OntologySkillPackage) -> bytes:
    buffer = BytesIO()
    with ZipFile(buffer, "w") as archive:
        for file in package.files:
            entry = ZipInfo(file.path, date_time=(1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            archive.writestr(entry, file.content.encode("utf-8"), compress_type=ZIP_DEFLATED)
    return buffer.getvalue()


def _json(value: object) -> str:
    return json.dumps(value, ensure_ascii=False, indent=2, sort_keys=True) + "\n"


def _with_manifest(files: dict[str, str], skill_name: str, kind: str, **metadata: object) -> tuple[SkillFile, ...]:
    manifest = {
        "skill_name": skill_name,
        "kind": kind,
        "data_included": False,
        "files": sorted([*files, "manifest.json"]),
        **{key: str(value) if isinstance(value, UUID) else value for key, value in metadata.items()},
    }
    return tuple(
        SkillFile(path, content) for path, content in sorted({**files, "manifest.json": _json(manifest)}.items())
    )


def _question_instructions(
    definition: OntologyDefinition, workspace: EnterpriseOntology, version: EnterpriseOntologyVersion, base: str
) -> str:
    return f"""---
name: ontology-question
description: 按固定的 MimirQ 企业本体运行版本问数和查询业务语义。
---

# 问数 Skill

- 本体标识 `{definition.ontology}`，ontology_id `{workspace.id}`
- 运行版本：版本 {version.number}，version_id `{version.id}`

先阅读 `references/index.md`，再按问题读取相关对象、关系、指标、规则或函数的资料。使用其中定义的语义标识、业务主键、指标单位与筛选口径。

## 运行接口

- `POST {base}/ask`：提交 `question`，可带 `history`、`dataset_ids`、`document_ids` 和 `observed_at`。
- `POST {base}/ask/knowledge`：提交 `question` 与至少一个 `dataset_ids`，可带 `document_ids` 和 `observed_at`。按返回的引用标注知识库证据。
- `POST {base}/objects/{{object_type}}/lookup`：传入 `key` 对象，按业务主键查找实例。
- `POST {base}/relations/{{relation_id}}/from/{{object_type}}`：传入起点对象的 `key`，查询已定义关系。
- `POST {base}/metrics/{{metric_id}}`：按指标定义使用 `filters`、`group_by`、`start`、`end` 等参数计算。
- `POST {base}/rules/{{rule_id}}`：传入目标对象的 `key`，可带 `observed_at`，读取规则判定和证据。
- `POST {base}/functions/{{function_id}}`：使用与所引用指标相同的查询参数读取计算结果。

以上接口用于当前版本的只读查询，实际执行权限由平台接口实时校验。以返回结果、冲突和不可用信息为准。

本包仅包含语义定义与查询口径（`data_included: false`），不包含实例数据、数据库连接串或来源凭据。
"""


def _reference_index(definition: OntologyDefinition, number: int, files: dict[str, str]) -> str:
    sections = (
        ("对象", definition.object_types, "objects/{id}.md"),
        ("关系", definition.relations, "relations/{id}.md"),
        ("指标", definition.metrics, "metrics.md"),
        ("规则", definition.rules, "rules.md"),
        ("函数", definition.functions, "functions.md"),
    )
    lines = [f"# `{definition.ontology}` · 版本 {number}", "", "## 文件", ""]
    lines.extend(f"- `{path}`" for path in sorted([*files, "manifest.json", "references/index.md"]))
    for title, entries, path in sections:
        lines.extend(["", f"## {title}（{len(entries)}）", ""])
        lines.extend(
            f"- [`{key}`]({path.format(id=key)}) · {_cell(entry.label or key)}"
            for key, entry in sorted(entries.items())
        )
    return "\n".join(lines).rstrip() + "\n"


def _reference_files(definition: OntologyDefinition) -> dict[str, str]:
    bindings: dict[str, list[ObjectBinding]] = defaultdict(list)
    for binding in definition.bindings:
        bindings[binding.object_type].append(binding)

    files = {
        f"references/objects/{key}.md": _object_reference(key, obj, bindings[key])
        for key, obj in definition.object_types.items()
    }
    for key, relation in definition.relations.items():
        files[f"references/relations/{key}.md"] = (
            f"# {_cell(relation.label or key)}\n\n"
            f"- 标识：`{key}`\n"
            f"- 起点：[`{relation.source_type}`](../objects/{relation.source_type}.md)\n"
            f"- 终点：[`{relation.target_type}`](../objects/{relation.target_type}.md)\n"
            f"- 基数：`{relation.cardinality}`\n"
        )
    if definition.metrics:
        files["references/metrics.md"] = "# 指标\n" + "".join(
            _detail(key, metric.label or key, metric.model_dump(mode="json", exclude={"label"}, exclude_none=True))
            for key, metric in sorted(definition.metrics.items())
        )
    if definition.rules:
        files["references/rules.md"] = "# 规则\n" + "".join(
            _detail(key, rule.label or key, rule.model_dump(mode="json", exclude={"label"}, exclude_none=True))
            for key, rule in sorted(definition.rules.items())
        )
    if definition.functions:
        files["references/functions.md"] = "# 函数\n" + "".join(
            f"\n## {_cell(function.label or key)}\n\n"
            f"- 标识：`{key}`\n"
            f"- 口径：按 [`{function.metric}`](metrics.md) 的对象、过滤和聚合口径计算，返回数值。\n"
            for key, function in sorted(definition.functions.items())
        )
    return files


def _detail(key: str, label: str, payload: dict[str, object]) -> str:
    return f"\n## {_cell(label)} · `{key}`\n\n```json\n{_json(payload)}```\n"


def _object_reference(key: str, obj: ObjectDefinition, bindings: list[ObjectBinding]) -> str:
    business_key = " → ".join(f"`{field}`" for field in obj.key)
    lines = [
        f"# {_cell(obj.label or key)}",
        "",
        f"- 标识：`{key}`",
        f"- 业务主键（有序）：{business_key}",
        "",
        "| 标识 | 显示名 | 类型 | 枚举值 |",
        "| --- | --- | --- | --- |",
    ]
    for field, prop in sorted(obj.properties.items()):
        values = "、".join(_cell(value) for value in prop.enum) or "—"
        prop_type = f"{prop.type}（多值）" if prop.multiple else prop.type
        lines.append(f"| `{field}` | {_cell(prop.label or field)} | {prop_type} | {values} |")
    lines.extend(["", "## 绑定来源", ""])
    lines.extend(sorted(_binding_summary(binding) for binding in bindings) or ["暂无绑定来源。"])
    return "\n".join(lines) + "\n"


def _binding_summary(binding: ObjectBinding) -> str:
    if binding.edo_binding is not None:
        edo = binding.edo_binding
        source = f"EDO 表 {_cell(edo.table)}（EDO 版本 {edo.working_revision}）"
    elif binding.role == "document_evidence":
        source = "文档证据"
    elif binding.asset_id.startswith("catalog:"):
        source = "MySQL 目录表"
    else:
        source = "表格快照"
    return f"- `{binding.role}` · {source}"


def _cell(value: str) -> str:
    return " ".join(value.splitlines()).replace("|", "\\|")
