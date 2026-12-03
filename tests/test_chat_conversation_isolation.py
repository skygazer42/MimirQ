from copy import copy
from datetime import UTC, datetime
from pathlib import Path
from types import SimpleNamespace
from uuid import uuid4

import pytest
from alembic.config import Config
from alembic.script import ScriptDirectory
from fastapi import HTTPException
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from app.models.conversations.chat import Conversation
from app.models.identity.workspaces import TenantMember


def _criterion_value(expr):  # noqa: ANN001
    right = getattr(expr, "right", None)
    if hasattr(right, "value"):
        return right.value
    if hasattr(right, "effective_value"):
        return right.effective_value
    return right


def _matches(row: object, expr) -> bool:  # noqa: ANN001
    if isinstance(expr, tuple) and expr[0] == "or":
        return any(_matches(row, clause) for clause in expr[1])

    clauses = getattr(expr, "clauses", None)
    operator_name = getattr(getattr(expr, "operator", None), "__name__", "")
    if clauses is not None and operator_name == "or_":
        return any(_matches(row, clause) for clause in clauses)

    operator = getattr(getattr(expr, "operator", None), "__name__", "")
    left = getattr(expr, "left", None)
    key = getattr(left, "key", None)
    if not key:
        return True
    if operator == "eq":
        return getattr(row, key, None) == _criterion_value(expr)
    if operator == "ne":
        value = getattr(row, key, None)
        return value is not None and value != _criterion_value(expr)
    if operator == "in_op":
        return getattr(row, key, None) in _criterion_value(expr)
    if operator == "not_in_op":
        value = getattr(row, key, None)
        return value is not None and value not in _criterion_value(expr)
    if operator == "is_":
        return getattr(row, key, None) is None
    if operator == "is_not":
        return getattr(row, key, None) is not None
    return True


class _FakeQuery:
    def __init__(self, rows: list[object]) -> None:
        self._rows = list(rows)
        self._filters = []
        self._offset = 0
        self._limit: int | None = None
        self._entities = ()
        self._distinct = False

    def filter(self, *criteria):  # noqa: ANN001
        query = copy(self)
        query._filters = [*self._filters, *criteria]
        return query

    def with_entities(self, *entities):  # noqa: ANN001
        query = copy(self)
        query._entities = entities
        return query

    def distinct(self):
        query = copy(self)
        query._distinct = True
        return query

    def order_by(self, *_args, **_kwargs):  # noqa: ANN001
        return self

    def offset(self, value: int):
        query = copy(self)
        query._offset = int(value)
        return query

    def limit(self, value: int):
        query = copy(self)
        query._limit = int(value)
        return query

    def join(self, *_args, **_kwargs):  # noqa: ANN001
        return self

    def subquery(self):
        return SimpleNamespace(c=SimpleNamespace(id="id", rn="rn"))

    def update(self, values, synchronize_session=False):  # noqa: ANN001
        del synchronize_session
        rows = self._filtered()
        for row in rows:
            for key, value in values.items():
                attr = getattr(key, "key", key)
                setattr(row, attr, value)
        return len(rows)

    def _filtered(self) -> list[object]:
        rows = list(self._rows)
        for expr in self._filters:
            rows = [row for row in rows if _matches(row, expr)]
        return rows

    def count(self) -> int:
        return len(self._filtered())

    def first(self):
        rows = self._filtered()
        return rows[0] if rows else None

    def all(self) -> list[object]:
        rows = self._filtered()
        if self._entities:
            rows = [tuple(getattr(row, entity.key) for entity in self._entities) for row in rows]
        if self._distinct:
            rows = list(dict.fromkeys(rows))
        if self._offset:
            rows = rows[self._offset :]
        if self._limit is not None:
            rows = rows[: self._limit]
        return rows


class _FakeDB:
    def __init__(
        self,
        *,
        conversations: list[Conversation] | None = None,
        tenant_members: list[TenantMember] | None = None,
    ) -> None:
        self.conversations = list(conversations or [])
        self.tenant_members = list(tenant_members or [])
        self.added: list[object] = []
        self.deleted: list[object] = []
        self.commits = 0

    def query(self, *entities):  # noqa: ANN001
        first = entities[0] if entities else None
        if first is Conversation:
            return _FakeQuery(list(self.conversations))
        if first is TenantMember:
            return _FakeQuery(list(self.tenant_members))
        return _FakeQuery([])

    def add(self, value: object) -> None:
        self.added.append(value)
        if isinstance(value, Conversation):
            self.conversations.append(value)

    def delete(self, value: object) -> None:
        self.deleted.append(value)

    def commit(self) -> None:
        self.commits += 1

    def refresh(self, _value: object) -> None:
        return None

    def flush(self) -> None:
        return None


def test_create_conversation_sets_owner_account_id(monkeypatch: pytest.MonkeyPatch) -> None:
    import app.api.v1.conversations.history as conversations_api

    tenant_id = uuid4()
    dataset_id = uuid4()
    db = _FakeDB()
    monkeypatch.setattr(conversations_api.dataset_service, "ensure_member", lambda *_a, **_k: None, raising=True)
    monkeypatch.setattr(conversations_api.dataset_service, "get_dataset", lambda *_a, **_k: object(), raising=True)
    monkeypatch.setattr(
        conversations_api.dataset_service,
        "assert_dataset_readable",
        lambda *_a, **_k: None,
        raising=True,
    )

    created = conversations_api.create_conversation(
        SimpleNamespace(title="Owned", dataset_id=dataset_id, document_ids=[]),
        tenant_id=tenant_id,
        account_id="acct-1",
        db=db,
    )

    assert created.owner_account_id == "acct-1"


def test_ensure_conversation_access_fails_closed_for_ownerless_rows() -> None:
    import app.services.chat.conversation_access as conversation_access

    tenant_id = uuid4()
    conversation = Conversation(id=uuid4(), tenant_id=tenant_id, owner_account_id=None, document_ids=[])
    db = _FakeDB(
        conversations=[conversation],
        tenant_members=[
            TenantMember(tenant_id=tenant_id, user_id="acct-1", is_active=True, is_current=True),
            TenantMember(tenant_id=tenant_id, user_id="acct-2", is_active=True, is_current=True),
        ],
    )

    with pytest.raises(HTTPException) as exc_info:
        conversation_access.ensure_conversation_access(
            db=db,
            tenant_id=tenant_id,
            account_id="acct-1",
            conv=conversation,
        )

    assert exc_info.value.status_code == 403


def test_ensure_conversation_access_accepts_matching_legacy_user_id_without_writing() -> None:
    import app.services.chat.conversation_access as conversation_access

    tenant_id = uuid4()
    legacy_user_id = uuid4()
    conversation = Conversation(
        id=uuid4(),
        tenant_id=tenant_id,
        user_id=legacy_user_id,
        owner_account_id=None,
        document_ids=[],
    )
    db = _FakeDB(conversations=[conversation])

    allowed = conversation_access.ensure_conversation_access(
        db=db,
        tenant_id=tenant_id,
        account_id=str(legacy_user_id),
        conv=conversation,
    )

    assert allowed == []
    assert conversation.owner_account_id is None
    assert db.commits == 0


def test_ensure_conversation_access_fails_closed_for_ownerless_row_with_single_effective_member() -> None:
    import app.services.chat.conversation_access as conversation_access

    tenant_id = uuid4()
    conversation = Conversation(
        id=uuid4(),
        tenant_id=tenant_id,
        owner_account_id=None,
        document_ids=[],
    )
    db = _FakeDB(
        conversations=[conversation],
        tenant_members=[
            TenantMember(tenant_id=tenant_id, user_id="acct-1", is_active=True, is_current=True),
            TenantMember(tenant_id=tenant_id, user_id="acct-1", is_active=True, is_current=False),
            TenantMember(tenant_id=tenant_id, user_id="acct-2", is_active=False, is_current=True),
        ],
    )

    with pytest.raises(HTTPException) as exc_info:
        conversation_access.ensure_conversation_access(
            db=db,
            tenant_id=tenant_id,
            account_id="acct-1",
            conv=conversation,
        )

    assert exc_info.value.status_code == 403
    assert conversation.owner_account_id is None
    assert db.commits == 0


def test_ensure_conversation_access_rechecks_dataset_scope_readability(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import app.services.chat.conversation_access as conversation_access

    tenant_id = uuid4()
    dataset_id = uuid4()
    conversation = Conversation(
        id=uuid4(),
        tenant_id=tenant_id,
        owner_account_id="acct-1",
        dataset_id=dataset_id,
        document_ids=[],
    )

    monkeypatch.setattr(conversation_access.dataset_service, "get_dataset", lambda *_a, **_k: object(), raising=True)

    def _deny(*_args, **_kwargs) -> None:  # noqa: ANN001
        raise HTTPException(status_code=403, detail="dataset denied")

    monkeypatch.setattr(
        conversation_access.dataset_service,
        "assert_dataset_readable",
        _deny,
        raising=True,
    )

    with pytest.raises(HTTPException) as exc_info:
        conversation_access.ensure_conversation_access(
            db=object(),
            tenant_id=tenant_id,
            account_id="acct-1",
            conv=conversation,
        )

    assert exc_info.value.status_code == 403


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("name", "invoke"),
    [
        (
            "update",
            lambda mod, conv_id, tenant_id, db: mod.update_conversation(
                conv_id,
                SimpleNamespace(title="retitle", model_fields_set={"title"}),
                tenant_id=tenant_id,
                account_id="acct-2",
                db=db,
            ),
        ),
        (
            "messages",
            lambda mod, conv_id, tenant_id, db: mod.get_conversation_messages(
                conv_id,
                tenant_id=tenant_id,
                account_id="acct-2",
                db=db,
            ),
        ),
        (
            "export",
            lambda mod, conv_id, tenant_id, db: mod.export_conversation(
                conv_id,
                tenant_id=tenant_id,
                account_id="acct-2",
                db=db,
            ),
        ),
        (
            "delete",
            lambda mod, conv_id, tenant_id, db: mod.delete_conversation(
                conv_id,
                tenant_id=tenant_id,
                account_id="acct-2",
                db=db,
            ),
        ),
    ],
    ids=["update", "messages", "export", "delete"],
)
async def test_conversation_routes_reject_cross_account_access(
    monkeypatch: pytest.MonkeyPatch,
    name: str,
    invoke,
) -> None:
    import app.api.v1.conversations.history as conversations_api

    tenant_id = uuid4()
    conversation = Conversation(
        id=uuid4(),
        tenant_id=tenant_id,
        owner_account_id="acct-1",
        document_ids=[],
    )
    db = _FakeDB(conversations=[conversation])
    monkeypatch.setattr(conversations_api.dataset_service, "ensure_member", lambda *_a, **_k: None, raising=True)

    with pytest.raises(HTTPException) as exc_info:
        await invoke(conversations_api, conversation.id, tenant_id, db)

    assert exc_info.value.status_code == 403, name


def test_list_conversations_hides_other_accounts_open_scope_rows(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import app.api.v1.conversations.history as conversations_api

    tenant_id = uuid4()
    mine = Conversation(
        id=uuid4(),
        tenant_id=tenant_id,
        owner_account_id="acct-1",
        title="Mine",
        document_ids=[],
        message_count=1,
    )
    theirs = Conversation(
        id=uuid4(),
        tenant_id=tenant_id,
        owner_account_id="acct-2",
        title="Theirs",
        document_ids=[],
        message_count=1,
    )
    db = _FakeDB(conversations=[mine, theirs])
    monkeypatch.setattr(conversations_api.dataset_service, "ensure_member", lambda *_a, **_k: None, raising=True)

    response = conversations_api.list_conversations(
        tenant_id=tenant_id,
        account_id="acct-1",
        db=db,
    )

    assert response["total"] == 1
    assert [item["id"] for item in response["items"]] == [mine.id]


def test_list_conversations_searches_all_pages_by_title_and_latest_message(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import app.api.v1.conversations.history as conversations_api

    tenant_id = uuid4()
    title_match = Conversation(
        id=uuid4(),
        tenant_id=tenant_id,
        owner_account_id="acct-1",
        title="Needle in title",
        document_ids=[],
        message_count=1,
    )
    fillers = [
        Conversation(
            id=uuid4(),
            tenant_id=tenant_id,
            owner_account_id="acct-1",
            title=f"Conversation {index}",
            document_ids=[],
            message_count=1,
        )
        for index in range(55)
    ]
    message_match = Conversation(
        id=uuid4(),
        tenant_id=tenant_id,
        owner_account_id="acct-1",
        title="Older conversation",
        document_ids=[],
        message_count=1,
    )
    latest_message = SimpleNamespace(
        id=uuid4(),
        conversation_id=message_match.id,
        content="The latest message contains NEEDLE",
        created_at=None,
    )
    db = _FakeDB(conversations=[title_match, *fillers, message_match])
    monkeypatch.setattr(conversations_api.dataset_service, "ensure_member", lambda *_a, **_k: None, raising=True)
    monkeypatch.setattr(
        conversations_api,
        "_get_latest_messages_by_conversation_id",
        lambda _db, _tenant_id, conversation_ids: (
            {message_match.id: latest_message} if message_match.id in conversation_ids else {}
        ),
        raising=False,
    )

    def _apply_fake_search(query, *, tenant_id, search_term):  # noqa: ANN001
        del tenant_id
        query._rows = [  # noqa: SLF001 - focused fake query seam
            conversation
            for conversation in query._rows  # noqa: SLF001
            if search_term in str(conversation.title or "").casefold() or conversation.id == message_match.id
        ]
        return query

    monkeypatch.setattr(
        conversations_api,
        "_apply_conversation_search",
        _apply_fake_search,
        raising=False,
    )

    first_page = conversations_api.list_conversations(
        q="needle",
        limit=1,
        tenant_id=tenant_id,
        account_id="acct-1",
        db=db,
    )
    second_page = conversations_api.list_conversations(
        q="needle",
        skip=1,
        limit=1,
        tenant_id=tenant_id,
        account_id="acct-1",
        db=db,
    )

    assert first_page["total"] == 2
    assert first_page["has_more"] is True
    assert first_page["next_skip"] == 1
    assert [item["id"] for item in first_page["items"]] == [title_match.id]
    assert second_page["total"] == 2
    assert second_page["has_more"] is False
    assert second_page["next_skip"] is None
    assert [item["id"] for item in second_page["items"]] == [message_match.id]
    assert second_page["items"][0]["last_message"] == latest_message.content


def test_conversation_search_sql_uses_latest_message_and_literal_wildcards() -> None:
    import app.api.v1.conversations.history as conversations_api

    engine = create_engine("sqlite://")
    tenant_id = uuid4()
    percent_id = uuid4()
    percent_wildcard_id = uuid4()
    underscore_id = uuid4()
    underscore_wildcard_id = uuid4()
    old_message_only_id = uuid4()
    latest_message_id = uuid4()

    with engine.begin() as conn:
        conn.execute(
            text(
                """
                CREATE TABLE conversations (
                    id UUID PRIMARY KEY, tenant_id UUID, user_id UUID,
                    owner_account_id TEXT, dataset_id UUID, title TEXT,
                    title_source TEXT, document_ids TEXT, message_count INTEGER,
                    created_at DATETIME, updated_at DATETIME
                )
                """
            )
        )
        conn.execute(
            text(
                """
                CREATE TABLE messages (
                    id UUID PRIMARY KEY, tenant_id UUID, conversation_id UUID,
                    role TEXT, content TEXT, citations TEXT, token_count INTEGER,
                    message_metadata TEXT, created_at DATETIME
                )
                """
            )
        )
        for conversation_id, title in (
            (percent_id, "100% literal"),
            (percent_wildcard_id, "100X literal"),
            (underscore_id, "under_score"),
            (underscore_wildcard_id, "underXscore"),
            (old_message_only_id, "old message only"),
            (latest_message_id, "latest message"),
        ):
            conn.execute(
                text(
                    """
                    INSERT INTO conversations
                        (id, tenant_id, owner_account_id, title, title_source, document_ids, message_count)
                    VALUES (:id, :tenant_id, 'acct-1', :title, 'manual', '[]', 1)
                    """
                ),
                {"id": conversation_id.hex, "tenant_id": tenant_id.hex, "title": title},
            )

        for conversation_id, content, created_at in (
            (old_message_only_id, "needle was here", "2026-01-01 00:00:00"),
            (old_message_only_id, "latest no longer matches", "2026-01-02 00:00:00"),
            (latest_message_id, "older value", "2026-01-01 00:00:00"),
            (latest_message_id, "latest NEEDLE value", "2026-01-02 00:00:00"),
        ):
            conn.execute(
                text(
                    """
                    INSERT INTO messages
                        (id, tenant_id, conversation_id, role, content, citations, created_at)
                    VALUES (:id, :tenant_id, :conversation_id, 'user', :content, '[]', :created_at)
                    """
                ),
                {
                    "id": uuid4().hex,
                    "tenant_id": tenant_id.hex,
                    "conversation_id": conversation_id.hex,
                    "content": content,
                    "created_at": created_at,
                },
            )

    def _matching_ids(db: Session, term: str) -> set:
        query = db.query(Conversation.id).filter(
            Conversation.tenant_id == tenant_id,
            Conversation.owner_account_id == "acct-1",
        )
        return {
            row[0]
            for row in conversations_api._apply_conversation_search(
                query,
                tenant_id=tenant_id,
                search_term=term,
            ).all()
        }

    with Session(engine) as db:
        assert _matching_ids(db, "%") == {percent_id}
        assert _matching_ids(db, "_") == {underscore_id}
        assert _matching_ids(db, "needle") == {latest_message_id}


def test_list_conversations_hides_revoked_dataset_scope(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import app.api.v1.conversations.history as conversations_api

    tenant_id = uuid4()
    allowed = Conversation(
        id=uuid4(),
        tenant_id=tenant_id,
        owner_account_id="acct-1",
        title="Open",
        document_ids=[],
        message_count=1,
    )
    revoked = Conversation(
        id=uuid4(),
        tenant_id=tenant_id,
        owner_account_id="acct-1",
        title="Revoked",
        dataset_id=uuid4(),
        document_ids=[],
        message_count=1,
    )
    db = _FakeDB(conversations=[allowed, revoked])
    monkeypatch.setattr(conversations_api.dataset_service, "ensure_member", lambda *_a, **_k: None, raising=True)
    monkeypatch.setattr(conversations_api.dataset_service, "get_dataset", lambda *_a, **_k: object(), raising=True)

    def _deny(*_args, **_kwargs) -> None:  # noqa: ANN001
        raise HTTPException(status_code=403, detail="dataset denied")

    monkeypatch.setattr(conversations_api.dataset_service, "assert_dataset_readable", _deny, raising=True)

    response = conversations_api.list_conversations(
        tenant_id=tenant_id,
        account_id="acct-1",
        db=db,
    )

    assert [item["id"] for item in response["items"]] == [allowed.id]
    assert response["total"] == 1
    assert response["returned"] == 1
    assert response["next_skip"] is None


def test_list_conversations_keeps_unmigrated_legacy_row_fail_closed(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import app.api.v1.conversations.history as conversations_api

    tenant_id = uuid4()
    legacy_user_id = uuid4()
    legacy = Conversation(
        id=uuid4(),
        tenant_id=tenant_id,
        user_id=legacy_user_id,
        owner_account_id=None,
        title="Legacy",
        document_ids=[],
        message_count=1,
    )
    db = _FakeDB(conversations=[legacy])
    monkeypatch.setattr(conversations_api.dataset_service, "ensure_member", lambda *_a, **_k: None, raising=True)

    response = conversations_api.list_conversations(
        tenant_id=tenant_id,
        account_id=str(legacy_user_id),
        db=db,
    )

    assert response["total"] == 0
    assert response["items"] == []
    assert legacy.owner_account_id is None


def test_list_conversations_only_materializes_the_requested_page(monkeypatch: pytest.MonkeyPatch) -> None:
    import app.api.v1.conversations.history as conversations_api

    tenant_id = uuid4()
    rows = [
        Conversation(
            id=uuid4(), tenant_id=tenant_id, owner_account_id="acct-1", document_ids=[], message_count=0,
            created_at=datetime(2026, 1, 1, tzinfo=UTC),
        )
        for _ in range(501)
    ]
    monkeypatch.setattr(conversations_api.dataset_service, "ensure_member", lambda *_a, **_k: None)
    loaded = []
    query_all = _FakeQuery.all

    def record_all(query):  # noqa: ANN001
        result = query_all(query)
        loaded.extend(row for row in result if isinstance(row, Conversation))
        return result

    monkeypatch.setattr(_FakeQuery, "all", record_all)
    response = conversations_api.list_conversations(
        skip=20, limit=20, tenant_id=tenant_id, account_id="acct-1", db=_FakeDB(conversations=rows)
    )

    assert response["total"] == 501
    assert response["has_more"] is True
    assert response["next_skip"] == 40
    assert [item["id"] for item in response["items"]] == [row.id for row in rows[20:40]]
    assert len(loaded) == 20


def test_list_conversations_document_acl_and_missing_scope_pagination(monkeypatch: pytest.MonkeyPatch) -> None:
    import app.api.v1.conversations.history as conversations_api

    tenant_id = uuid4()
    allowed_id, denied_id, missing_id = uuid4(), uuid4(), uuid4()
    scopes = [[denied_id], [missing_id], [missing_id, denied_id], [allowed_id, denied_id], [], None]
    rows = [
        Conversation(
            id=uuid4(), tenant_id=tenant_id, owner_account_id="acct-1", document_ids=scope, message_count=0,
            created_at=datetime(2026, 1, 1, tzinfo=UTC),
        )
        for scope in scopes
    ]
    rows.append(Conversation(id=uuid4(), tenant_id=uuid4(), owner_account_id="acct-1", document_ids=[]))
    monkeypatch.setattr(conversations_api.dataset_service, "ensure_member", lambda *_a, **_k: None)
    monkeypatch.setattr(
        conversations_api, "get_allowed_document_id_sets", lambda *_a, **_k: ({allowed_id}, {missing_id})
    )
    db = _FakeDB(conversations=rows)
    first = conversations_api.list_conversations(limit=2, tenant_id=tenant_id, account_id="acct-1", db=db)
    second = conversations_api.list_conversations(skip=2, limit=2, tenant_id=tenant_id, account_id="acct-1", db=db)
    past_end = conversations_api.list_conversations(skip=10, tenant_id=tenant_id, account_id="acct-1", db=db)

    assert first["total"] == second["total"] == past_end["total"] == 4
    assert [item["id"] for item in first["items"]] == [rows[1].id, rows[3].id]
    assert first["next_skip"] == 2
    assert [item["id"] for item in second["items"]] == [rows[4].id, rows[5].id]
    assert second["has_more"] is False
    assert past_end["items"] == []


@pytest.mark.parametrize("status_code", [403, 404, 500])
def test_list_conversations_dataset_failures(monkeypatch: pytest.MonkeyPatch, status_code: int) -> None:
    import app.api.v1.conversations.history as conversations_api

    tenant_id = uuid4()
    dataset_id = uuid4()
    rows = [
        Conversation(id=uuid4(), tenant_id=tenant_id, owner_account_id="acct-1", dataset_id=dataset_id, document_ids=[]),
        Conversation(id=uuid4(), tenant_id=tenant_id, owner_account_id="acct-1", document_ids=[]),
    ]
    monkeypatch.setattr(conversations_api.dataset_service, "ensure_member", lambda *_a, **_k: None)

    def deny(*_a, **_k):  # noqa: ANN001
        raise HTTPException(status_code=status_code, detail="dataset unavailable")

    monkeypatch.setattr(conversations_api.dataset_service, "get_dataset", deny)
    if status_code == 500:
        with pytest.raises(HTTPException) as exc_info:
            conversations_api.list_conversations(tenant_id=tenant_id, account_id="acct-1", db=_FakeDB(conversations=rows))
        assert exc_info.value.status_code == 500
    else:
        response = conversations_api.list_conversations(
            tenant_id=tenant_id, account_id="acct-1", db=_FakeDB(conversations=rows)
        )
        assert response["total"] == 1
        assert [item["id"] for item in response["items"]] == [rows[1].id]


def test_resolve_chat_conversation_scope_sets_owner_for_new_conversation() -> None:
    import app.services.chat.scope as chat_scope

    tenant_id = uuid4()
    db = _FakeDB()

    resolved = chat_scope.resolve_chat_conversation_scope(
        db=db,
        tenant_id=tenant_id,
        account_id="acct-1",
        conversation_id=None,
        request_document_ids=None,
        request_dataset_id=None,
        request_message="hello",
        allow_empty_docs=True,
        allow_open_scope=True,
        conversation_not_found_detail="missing",
        dataset_required_detail="dataset required",
        document_scope_mismatch_detail="mismatch",
        empty_scope_detail="empty",
    )

    assert resolved.conversation.owner_account_id == "acct-1"


def test_resolve_chat_conversation_scope_rejects_cross_account_continuation() -> None:
    import app.services.chat.scope as chat_scope

    tenant_id = uuid4()
    conversation = Conversation(
        id=uuid4(),
        tenant_id=tenant_id,
        owner_account_id="acct-1",
        document_ids=[],
    )
    db = _FakeDB(conversations=[conversation])

    with pytest.raises(HTTPException) as exc_info:
        chat_scope.resolve_chat_conversation_scope(
            db=db,
            tenant_id=tenant_id,
            account_id="acct-2",
            conversation_id=conversation.id,
            request_document_ids=None,
            request_dataset_id=None,
            request_message="continue",
            allow_empty_docs=True,
            allow_open_scope=True,
            conversation_not_found_detail="missing",
            dataset_required_detail="dataset required",
            document_scope_mismatch_detail="mismatch",
            empty_scope_detail="empty",
        )

    assert exc_info.value.status_code == 403


def test_ag_ui_thread_creation_keeps_the_supplied_id_and_authorized_document_scope(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import app.services.chat.scope as chat_scope

    tenant_id, thread_id, document_id = uuid4(), uuid4(), uuid4()
    db = _FakeDB()
    checked_documents = []

    def authorized_documents(_db, actual_tenant_id, account_id, document_ids):
        checked_documents.append((actual_tenant_id, account_id, document_ids))
        return [document_id]

    monkeypatch.setattr(chat_scope, "filter_allowed_document_ids", authorized_documents)
    resolved = chat_scope.resolve_chat_conversation_scope(
        db=db,
        tenant_id=tenant_id,
        account_id="acct-1",
        conversation_id=thread_id,
        request_document_ids=[document_id],
        request_dataset_id=None,
        request_message="hello",
        allow_empty_docs=True,
        allow_open_scope=False,
        conversation_not_found_detail="missing",
        dataset_required_detail="dataset required",
        document_scope_mismatch_detail="mismatch",
        empty_scope_detail="empty",
        create_conversation_if_missing=True,
    )

    assert resolved.conversation_id == thread_id
    assert resolved.conversation.owner_account_id == "acct-1"
    assert resolved.allowed_doc_ids == [document_id]
    assert checked_documents == [(tenant_id, "acct-1", [document_id])]
    assert db.added == [resolved.conversation]


@pytest.mark.parametrize("same_tenant,expected_status", [(True, 403), (False, 404)])
def test_ag_ui_existing_thread_is_never_recreated_for_an_unauthorized_account(
    same_tenant: bool, expected_status: int
) -> None:
    import app.services.chat.scope as chat_scope

    tenant_id, thread_id = uuid4(), uuid4()
    conversation = Conversation(
        id=thread_id,
        tenant_id=tenant_id if same_tenant else uuid4(),
        owner_account_id="owner-account",
        document_ids=[],
    )
    db = _FakeDB(conversations=[conversation])
    with pytest.raises(HTTPException) as error:
        chat_scope.resolve_chat_conversation_scope(
            db=db,
            tenant_id=tenant_id,
            account_id="other-account",
            conversation_id=thread_id,
            request_document_ids=None,
            request_dataset_id=None,
            request_message="overwrite",
            allow_empty_docs=True,
            allow_open_scope=True,
            conversation_not_found_detail="missing",
            dataset_required_detail="dataset required",
            document_scope_mismatch_detail="mismatch",
            empty_scope_detail="empty",
            create_conversation_if_missing=True,
        )

    assert error.value.status_code == expected_status
    assert db.added == []
    assert conversation.owner_account_id == "owner-account"


@pytest.mark.parametrize("constraint", ["conversations_pkey", "other_constraint"])
def test_ag_ui_thread_creation_rolls_back_and_only_translates_its_primary_key_collision(constraint: str) -> None:
    from psycopg2.errors import UniqueViolation
    from sqlalchemy.exc import IntegrityError

    import app.services.chat.scope as chat_scope

    class ConstraintViolation(UniqueViolation):
        @property
        def diag(self):
            return SimpleNamespace(constraint_name=constraint)

    class ConflictingDB(_FakeDB):
        rolled_back = False

        def flush(self) -> None:
            raise IntegrityError("INSERT conversations", {}, ConstraintViolation("conflict"))

        def rollback(self) -> None:
            self.rolled_back = True

    db = ConflictingDB()
    expected_error = HTTPException if constraint == "conversations_pkey" else IntegrityError
    with pytest.raises(expected_error) as error:
        chat_scope._create_conversation(
            db,
            tenant_id=uuid4(),
            account_id="acct-1",
            request_message="hello",
            scope_dataset_id=None,
            allowed_doc_ids=[],
            conversation_id=uuid4(),
        )

    assert db.rolled_back is True
    if isinstance(error.value, HTTPException):
        assert error.value.status_code == 409


def test_conversation_owner_runtime_migration_contracts_present() -> None:
    migrations_text = Path("app/infrastructure/database/migrations.py").read_text(encoding="utf-8")
    model_text = Path("app/models/conversations/chat.py").read_text(encoding="utf-8")
    alembic_text = Path("alembic/versions/0021_add_conversation_owner_account_id.py").read_text(encoding="utf-8")

    assert "ALTER TABLE conversations ADD COLUMN IF NOT EXISTS owner_account_id VARCHAR(255);" in migrations_text
    assert "UPDATE conversations SET owner_account_id = user_id::text" in migrations_text
    assert "CREATE INDEX IF NOT EXISTS ix_conversations_tenant_owner_account_id " in migrations_text
    assert "HAVING COUNT(DISTINCT tm.user_id) = 1" not in migrations_text
    assert "HAVING COUNT(DISTINCT tm.user_id) = 1" not in alembic_text
    assert 'Index("ix_conversations_tenant_owner_account_id", "tenant_id", "owner_account_id")' in model_text
    assert "owner_account_id = Column(String(255), nullable=True, index=True)" not in model_text


def test_latest_message_lookup_index_contract_present() -> None:
    model_text = Path("app/models/conversations/chat.py").read_text(encoding="utf-8")
    alembic_text = Path("alembic/versions/0022_add_latest_message_lookup_index.py").read_text(encoding="utf-8")

    expected = 'Index("ix_messages_tenant_conversation_created_at", "tenant_id", "conversation_id", "created_at")'
    assert expected in model_text
    assert "CREATE INDEX IF NOT EXISTS ix_messages_tenant_conversation_created_at" in alembic_text
    assert "ON messages (tenant_id, conversation_id, created_at)" in alembic_text


def test_alembic_migration_graph_has_single_head() -> None:
    script = ScriptDirectory.from_config(Config("alembic.ini"))

    assert script.get_heads() == ["0034_ontology_action_workflows"]
