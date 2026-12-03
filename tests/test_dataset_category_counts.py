from uuid import uuid4

from sqlalchemy import JSON, MetaData, create_engine
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Session

from app.models.datasets.access import DatasetGroupPermission, DatasetPermission, DatasetPermissionEnum
from app.models.datasets.records import Dataset, DatasetCategory, DatasetCategoryMembership
from app.models.identity.workspaces import TenantGroup, TenantGroupMember, TenantMember
from app.models.registry import REGISTERED_MODEL_MODULES
from app.services.datasets.categories import list_tree


def test_category_counts_include_descendants_without_duplicates_or_inaccessible_datasets():
    assert REGISTERED_MODEL_MODULES
    engine = create_engine("sqlite://")
    metadata = MetaData()
    for model in (
        Dataset,
        DatasetCategory,
        DatasetCategoryMembership,
        DatasetPermission,
        DatasetGroupPermission,
        TenantMember,
        TenantGroup,
        TenantGroupMember,
    ):
        table = model.__table__.to_metadata(metadata)
        for column in table.columns:
            if isinstance(column.type, JSONB):
                column.type = JSON()
    metadata.create_all(engine)
    tenant_id, other_tenant = uuid4(), uuid4()
    root_id, child_id, empty_id = uuid4(), uuid4(), uuid4()
    shared_id, child_only_id, private_id, foreign_id = (uuid4() for _ in range(4))
    with Session(engine) as db:
        db.add(TenantMember(tenant_id=tenant_id, user_id="reader", role="viewer", is_active=True))
        db.add_all(
            [
                DatasetCategory(id=root_id, tenant_id=tenant_id, name="工业控制"),
                DatasetCategory(id=child_id, tenant_id=tenant_id, name="PLC", parent_id=root_id),
                DatasetCategory(id=empty_id, tenant_id=tenant_id, name="空分类"),
            ]
        )
        db.add_all(
            Dataset(
                id=identity,
                tenant_id=scope,
                name=name,
                permission=permission,
                owner_id="someone-else",
            )
            for identity, scope, name, permission in (
                (shared_id, tenant_id, "双重归类", DatasetPermissionEnum.ALL_TEAM_MEMBERS),
                (child_only_id, tenant_id, "仅子分类", DatasetPermissionEnum.ALL_TEAM_MEMBERS),
                (private_id, tenant_id, "私有数据集", DatasetPermissionEnum.ONLY_ME),
                (foreign_id, other_tenant, "其他租户", DatasetPermissionEnum.ALL_TEAM_MEMBERS),
            )
        )
        db.add_all(
            DatasetCategoryMembership(tenant_id=scope, dataset_id=identity, category_id=category)
            for scope, identity, category in (
                (tenant_id, shared_id, root_id),
                (tenant_id, shared_id, child_id),
                (tenant_id, child_only_id, child_id),
                (tenant_id, private_id, child_id),
                (other_tenant, foreign_id, child_id),
            )
        )
        db.flush()
        tree = list_tree(db, tenant_id=tenant_id, account_id="reader")
        roots = {node.id: node for node in tree.items}
        assert tree.total == 3
        assert roots[root_id].datasets == 2
        assert roots[root_id].children[0].datasets == 2
        assert roots[empty_id].datasets == 0
    engine.dispose()
