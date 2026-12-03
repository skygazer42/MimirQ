import hashlib
import json
from dataclasses import asdict

from app.rag.llm.prompts.builtin_library import list_builtin_prompt_templates


def test_builtin_prompt_library_content_is_byte_stable() -> None:
    templates = list_builtin_prompt_templates()
    payload = json.dumps(
        [asdict(template) for template in templates],
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    )

    assert len(templates) == 33
    assert hashlib.sha256(payload.encode()).hexdigest() == (
        "d0348a9c312952fa6d1073a4792806f3294248dec4cb6a6412beaa109148b052"
    )


def test_builtin_prompt_display_copy_explains_the_user_task() -> None:
    for template in list_builtin_prompt_templates():
        display_copy = f"{template.name} {template.description} {' '.join(template.tags)}"
        for developer_term in (
            "灵感来源", "本仓", "commit", "护城河", "MimirQ", "P0", "grounding + scope", "ibm_champion", "moat"
        ):
            assert developer_term not in display_copy, template.template_key
        assert "<prompt_provenance>" not in template.content
        assert "<security_policy>" in template.content
