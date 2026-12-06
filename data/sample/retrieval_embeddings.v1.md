# 样例嵌入回放

`retrieval_embeddings.v1.json.gz` 保存 SiliconFlow `BAAI/bge-m3` 实际返回的 77 条、1024 维向量，包括两个检索样例和 21 个解析样例的正文、原始问题。模型输入只折叠空白，不包含期望分块编号、标准答案或相关性分数。

CI 设置 `RAGVIA_SAMPLE_EMBEDDING_SNAPSHOT=data/sample/retrieval_embeddings.v1.json.gz`，以真实 Milvus BM25、向量索引和现有融合排序执行检索。模型向量由快照读取；未录制的正文或问题直接失败，不使用随机向量、备用模型或预设检索结果。报告记录来源模型及快照 SHA-256。

此回放检查固定语料的解析、存储、召回及排序，不能代替在线模型质量或大规模问答评测。原始题目、期望分块及验收阈值保持不变。

更新快照时，先不设置该环境变量，运行 `scripts/run_sample_parsing_retrieval_proof.py` 生成解析 fixture，再用 `scripts/record_sample_embeddings.py --parsing-fixtures <输出目录>` 重新录制。凭据仅通过 `SILICONFLOW_API_KEY` 环境变量提供，不写入快照。
