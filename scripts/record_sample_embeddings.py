"""Record real embeddings for the fixed sample suite; never record expected answers."""

import argparse
import gzip
import json
import os
import sys
from datetime import UTC, datetime
from pathlib import Path

import requests

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))


def main() -> None:
    from app.rag.embedding.utils import decode_embedding_response

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--parsing-fixtures", type=Path, required=True)
    args = parser.parse_args()
    paths = sorted(args.parsing_fixtures.glob("*.fixture.json"))
    if len(paths) != 21:
        raise ValueError("The sample suite requires all 21 parsed fixtures")
    paths += [
        REPO_ROOT / "data/sample/retrieval_fixture_v1.json",
        REPO_ROOT / "data/sample/retrieval_fixture_hybrid_v1.json",
    ]
    texts: set[str] = set()
    for path in paths:
        payload = json.loads(path.read_text(encoding="utf-8"))
        texts.update(" ".join(doc["text"].split()) for doc in payload["documents"])
        texts.update(" ".join(query["question"].split()) for query in payload["queries"])
    ordered = sorted(texts)
    vectors = {}
    with requests.Session() as session:
        session.headers["Authorization"] = "Bearer " + os.environ["SILICONFLOW_API_KEY"]
        for start in range(0, len(ordered), 16):
            batch = ordered[start : start + 16]
            response = session.post(
                "https://api.siliconflow.cn/v1/embeddings", json={"model": "BAAI/bge-m3", "input": batch}, timeout=60
            )
            response.raise_for_status()
            result = decode_embedding_response(response.json()["data"], count=len(batch), dimension=1024)
            vectors.update(zip(batch, result, strict=True))
    payload = {
        "schema": "ragvia.embedding_snapshot.v1",
        "model": "BAAI/bge-m3",
        "dimension": 1024,
        "api_base": "https://api.siliconflow.cn/v1",
        "recorded_at": datetime.now(UTC).isoformat(),
        "vectors": vectors,
    }
    target = REPO_ROOT / "data/sample/retrieval_embeddings.v1.json.gz"
    with gzip.GzipFile(filename=str(target), mode="wb", mtime=0) as stream:
        stream.write(json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8"))
    print(f"Recorded {len(vectors)} real model vectors to {target}")


if __name__ == "__main__":
    main()
