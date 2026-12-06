<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./web/public/brand/ragvia/logo-inverse.svg"/>
  <img src="./web/public/brand/ragvia/logo.svg" alt="Ragvia" width="236"/>
</picture>

<h1>Ragvia</h1>

<p><strong>可观察、可替换、可回归的企业级 RAG 与语义知识基础设施</strong><br/><sub>中文优先 · 从文档解析、清洗治理、企业本体到混合检索与回归门禁，每一步都可检查输入、输出与版本</sub></p>

<p>
  <a href="#为什么做-ragvia">项目定位</a> ·
  <a href="#产品界面">产品界面</a> ·
  <a href="#核心能力">核心能力</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#与主流平台的功能对比">平台对比</a> ·
  <a href="#真实场景验证">800 题实测</a> ·
  <a href="./docs/releases/v2.0.0.md">v2.0.0 发布说明</a>
</p>

<p>
  <a href="https://github.com/skygazer42/MimirQ/actions/workflows/ci.yml"><img src="https://github.com/skygazer42/MimirQ/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"/></a>
  <a href="https://github.com/skygazer42/MimirQ/actions/workflows/security.yml"><img src="https://github.com/skygazer42/MimirQ/actions/workflows/security.yml/badge.svg?branch=main" alt="Security status"/></a>
  <a href="./docs/releases/v2.0.0.md"><img src="https://img.shields.io/badge/release-v2.0.0-D95829.svg" alt="Release v2.0.0"/></a>
  <a href="https://www.apache.org/licenses/LICENSE-2.0"><img src="https://img.shields.io/badge/License-Apache_2.0-475569.svg" alt="License: Apache 2.0"/></a>
  <a href="https://www.python.org/downloads/"><img src="https://img.shields.io/badge/python-3.11+-475569.svg" alt="Python 3.11+"/></a>
</p>

<sub><a href="./README.md">简体中文</a> · <a href="./README_EN.md">English</a> · <a href="./README_JA.md">日本語</a> · <a href="./README_KO.md">한국어</a></sub>

</div>

---

> **v2.0.0 正式发布（主分支 `main`）**：Ragvia 品牌与暖纸感企业工作台、企业本体（建模 / 固定版本运行 / 问数与生成 Skill 包）、知识库 ↔ 本体双向绑定闭环已全部合入 `main`（GitHub 仓库仍为 `skygazer42/MimirQ`）。详见 [v2.0.0 发布说明](./docs/releases/v2.0.0.md) 与 [发布索引](./docs/releases/README.md)。

## 为什么做 Ragvia

**企业知识库真正难的，不是把文档向量化，而是让错误可定位、策略可替换、质量可回归。**

| 可检查 | 可替换 | 可回归 |
|:---|:---|:---|
| 查看解析、治理、切块、召回、重排与逐句引用证据 | 按文档与业务场景切换解析器、切块策略、索引、本体与模型 | 用 Golden 评测集、消融对比、Trace 与质量门禁守住版本质量 |

Ragvia 起源于真实的政务与工业知识库交付。回答出错时，团队必须能迅速定位问题究竟出在解析丢表、治理漏规则、切块断语义、召回漏证据、重排错序，还是生成偏离原文。把整条链路藏在一个“上传并开始问答”的按钮后面，原型很快，长期交付却难以估算、验收和治理。

> **一条可控的企业知识流水线**
>
> `预检摸底` → `场景化解析` → `清洗治理` → `业务切块` → `向量 / 全文 / 图谱与本体索引`<br/>→ `多通道混合召回` → `重排与逐句引用` → `反馈反哺与 Golden 回归`

真实项目应先抽样评估数据，再按材料选择解析器：复杂版式或扫描件可比较 [MinerU](https://opendatalab.github.io/MinerU/) / [DeepDoc](https://github.com/infiniflow/ragflow/tree/main/deepdoc)，公式、表格与版面结构密集的资料可评估 [Docling](https://docling-project.github.io/docling/)，数字原生 Office 或纯文本可从 [MarkItDown](https://github.com/microsoft/markitdown) 等轻量路径开始。高风险资料仍需人工校验。

| 你的目标 | 更合适的选择 |
|:---|:---|
| 业务简单、流程稳定、低代码应用编排优先 | Dify、FastGPT 等应用平台通常更快 |
| 一体化使用 DeepDoc 与 GraphRAG | RAGFlow 是成熟选择 |
| 知识链路需要可替换、可审计、语义本体治理与回归验收 | 使用 Ragvia，或将其作为 Dify 的外部可治理知识层 |

当前仓库覆盖 **30 个解析后端、86 种切块策略、13 类重排器、11 类企业本体资产**，并保留固定 800 题的公开复测证据。完整方法见 [企业知识流水线设计准则](./docs/guides/rag_platform_design_principles.md)。

## 产品界面

以下截图全部采集自 **Ragvia v2.0.0** 真实界面（使用公开工业运维与合规演示样例，不含生产数据）。

<table>
  <tr>
    <td colspan="2" align="center">
      <img src="./docs/images/screenshots/dataset-management.png" alt="Ragvia 数据集与知识库管理" width="100%"/>
      <br/><strong>数据集与知识库管理</strong>
      <br/><sub>按分类、处理状态与权限集中管理知识库，右侧同屏查看文档统计、默认管线与扩展工具入口。</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/images/screenshots/data-governance.png" alt="Ragvia 数据治理工作台" width="100%"/>
      <br/><strong>数据治理工作台</strong>
      <br/><sub>在同一工作台完成文档预览、健康度评分、规则清洗、标注与切块流转。</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/images/screenshots/knowledge-graph.png" alt="Ragvia 知识图谱画布" width="100%"/>
      <br/><strong>知识图谱与快照</strong>
      <br/><sub>按实体、事件与关系多维探索知识网络，支持路径发现、网络分析与跨版本快照对比。</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/images/screenshots/ragvia-ontology-modeling.png" alt="Ragvia 企业本体建模工作台" width="100%"/>
      <br/><strong>企业本体工作台</strong>
      <br/><sub>支持对象、关系、数据源绑定、指标、规则与函数建模，发布不可变运行版本并导出问数 Skill 包。</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/images/screenshots/rag-evaluation.png" alt="Ragvia Golden 回归评测" width="100%"/>
      <br/><strong>Golden 回归评测与消融</strong>
      <br/><sub>标准问答集、Faithfulness / Recall / MRR 指标、标准证据命中与历史运行对照同屏可查。</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/images/screenshots/ingestion-monitor.png" alt="Ragvia 入库管理与执行监控" width="100%"/>
      <br/><strong>入库管理与执行监控</strong>
      <br/><sub>跟踪批量导入、解析与隔离状态，支持连接器定时同步与失败重试。</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/images/screenshots/settings.png" alt="Ragvia 系统设置与模型接入" width="100%"/>
      <br/><strong>模型接入、解析器与系统设置</strong>
      <br/><sub>统一管理 13 家语言模型、Embedding / Reranker、10 类解析引擎与导航权限开关。</sub>
    </td>
  </tr>
</table>

> 更多界面（企业本体固定版本运行、问数 Skill 包抽屉、知识库绑定本体流程）见 [v2.0.0 发布说明](./docs/releases/v2.0.0.md) 与 [完整操作指南](./docs/user_guide.md)。

## 核心能力

- **全链路可观测文档入库**：入库前预检扫描、30 种解析后端按需切换、文档级治理清洗与规则包、86 种切块策略可视化预览对比、隔离队列与死信重试。
- **多通道混合检索与引用溯源**：Milvus 向量 + 原生 BM25 / 稀疏召回 / ColBERT / RRF 融合与 13 类重排器，提供检索 Trace、逐句原文定位与 Evidence Capsule 契约。
- **企业本体与知识库双向闭环**：11 类本体资产建模，支持 Table Store / MySQL / EDO 主数据绑定与不可变运行版本；知识库可直接绑定已有本体（后续增量文档自动沿用本体抽取），或基于知识库资产一键生成新本体并回绑；每个运行版本自带标准 **问数 Skill 包** 与平台内置 **生成本体 Skill 包**（支持抽屉预览与 ZIP 下载）。
- **知识图谱与评测反哺闭环**：实体/事件/关系抽取、跨版本图谱快照对比；问答反馈质检 → 反哺候选审核 → 沉淀 Golden 回归评测集与消融实验对比。
- **企业安全与权限治理**：文档级 ACL + Security Trimming、RBAC、成员组、SCIM / OIDC / SAML SSO、Input/Output Guard、PII 脱敏、审计日志与访问复核。

## 快速开始

### 前置要求

- [Docker](https://docs.docker.com/get-docker/) 20.10+ 与 [Docker Compose](https://docs.docker.com/compose/install/) 2.0+
- GNU Make；Docker 一键启动另需 Python 3.9+ 生成配置
- 源码开发模式另需 Python 3.11+、Node.js 20+ 与 pnpm 10.26
- 至少 4 核 CPU / 16 GB RAM / 50 GB 磁盘

### 初始化

```bash
git clone --depth 1 --single-branch --branch main https://github.com/skygazer42/MimirQ.git
cd MimirQ
make init
```

`make init` 只创建缺失的 `.env` 和 `web/.env.local`，不会覆盖已有配置。编辑 `.env`，按部署场景填写：

- 默认模型调用：`LLM_API_KEY`（必填）
- 自定义 LLM：`LLM_API_BASE`、`LLM_MODEL`
- 独立 Embedding：`EMBEDDING_API_BASE`、`EMBEDDING_API_KEY`、`EMBEDDING_MODEL`
- 启用 Reranker：`ENABLE_RERANKER`、`RERANKER_API_BASE`、`RERANKER_API_KEY`、`RERANKER_MODEL`
- 自动创建首个管理员：`INITIAL_ADMIN_EMAIL`、`INITIAL_ADMIN_USERNAME`、`INITIAL_ADMIN_PASSWORD`

字段取值、独立模型服务和管理员初始化规则见 [模型服务与首次管理员配置](./docs/guides/model_services.md)；启动后的建库、入库、检索、本体与运维全流程见 [完整操作指南](./docs/user_guide.md)。

| 启动方式 | 适用场景 | 应用运行位置 |
|:---|:---|:---|
| **Docker 一键启动（推荐）** | 首次体验、服务器部署 | 前端、API、Worker 与依赖服务均在容器中 |
| **源码开发模式** | 前后端开发、热更新调试 | `.venv` + pip 运行 API，pnpm 运行 Web；Docker 运行基础设施 |

### 方式一：Docker 一键启动

```bash
make up-web
make api-ping
```

启动后访问 [http://localhost:3000](http://localhost:3000)；未预置管理员时，在页面注册首个账户。首次构建、代理、生产凭据和网络配置见 [Docker Compose 部署指南](./docs/deployment/docker_compose.md)。

停止使用 `make down`；清空持久化数据使用 `make docker-reset`；连同本项目服务镜像删除使用 `make docker-purge`。Ragvia 固定使用独立的 `mimirq` Compose 项目名，不会把同机 Dify 当成本项目；后两项不可恢复。详见 [Docker Compose 部署指南](./docs/deployment/docker_compose.md#4-数据卷与清理)。

#### 按文档类型启用可选解析器

默认使用内置 DeepDoc，其他解析器按需启动：

| 文档场景 | 建议解析器 | 额外要求 | 启动命令 |
|:---|:---|:---|:---|
| 常规 PDF / Office / 文本 | 内置 DeepDoc | 无 | 无需额外容器 |
| 表格、公式与复杂版式，多格式 CPU 解析 | Docling Serve | CPU；独立镜像，不进入 Ragvia 主镜像 | `make up-docling` |
| 表格、公式、OCR 与复杂版式 GPU 解析 | Docling Serve CUDA | NVIDIA GPU；默认 CUDA 12.8 | `make up-docling-gpu` |
| PDF 转 Markdown，服务器无 GPU | Marker | CPU | `make up-marker` |
| 版面、表格与图片混合文档 | ETL4LLM | CPU | `make up-etl4llm` |
| 扫描件、OCR、复杂版面 | PaddleOCR-VL | NVIDIA GPU，建议预留 10 GiB | `make up-paddlevl` |
| 表格、公式与图片较多的 PDF | MinerU pipeline | NVIDIA GPU、首次下载模型 | `make up-mineru` |
| VLM 复杂 PDF | MinerU VLM | NVIDIA GPU，资源占用较高 | `make up-mineru-vlm` |
| 高精度 PDF OCR | olmOCR | NVIDIA GPU，建议 48 GiB 级显存 | `make up-olmocr` |
| 公式 / 表格 PDF 转 Markdown | MagicPDF | NVIDIA GPU | `make up-magicpdf` |
| PDF / 图片走外部视觉 OCR | Qianfan-OCR | 上游 URL 与 API Key，本地无需 GPU | `make up-qianfanocr` |

> **Docling 说明**：重依赖与模型仅存在于独立容器；CPU / GPU profile 共享 `5001` 端口，不能同时启动。源码开发命令与实测边界见 [Docling Serve 配置](./docs/quickstart.md#可选-启用-docling-serve独立-cpu-容器)。

### 方式二：本地源码运行（Python venv + pip + pnpm）

无需 Conda。FastAPI 运行在 Python `.venv` 中，Next.js 由 pnpm 启动，Docker 仅运行 PostgreSQL、Redis、Milvus 等基础设施：

```bash
make setup-host
```

`make setup-host` 会创建 `.venv`、安装前后端依赖、准备解析模型并启动基础设施。默认使用 API 进程内后台任务，打开两个终端即可运行：

```bash
# 终端 1：FastAPI（热更新）
make backend

# 终端 2：Next.js（热更新）
make web
```

需要独立 Worker 队列时见 [模型服务与首次管理员配置](./docs/guides/model_services.md)。验证前后端连通性：

```bash
make api-ping
```

结束主机进程后，执行 `make infra-down` 停止依赖服务。

### 服务地址

| 服务 | 地址 |
|:---:|:---|
| **前端 UI** | [http://localhost:3000](http://localhost:3000) |
| **API 文档** | [http://localhost:8000/docs](http://localhost:8000/docs) |

> `make up-lite` 保留 API/Worker 入口，向量索引统一使用共享 Milvus，关闭文档对象存储，默认不含前端。需要 UI 时另运行 `make web`，或直接使用 `make up-web`。更换 Embedding 模型后必须重建已有知识库索引；更多平台与 Windows 步骤见 [开发文档](./docs/quickstart.md)，可选政务示例见 [插件说明](./plugins/pipelines/changzhou-gov-service-knowledge/README.md)。

## Dify 接入

Ragvia 可作为 Dify 的可治理 RAG 层接入现有应用，不重复实现通用画布：

- **External Knowledge API**：Dify 负责编排与生成，Ragvia 负责文档治理、检索、重排、权限过滤和证据返回。
- **Workflow HTTP 节点**：Dify 负责自定义路由与参数，Ragvia 按指定知识范围返回证据与 Trace。

<p align="center">
  <a href="./docs/images/screenshots/dify-mimirq-http-workflow.png">
    <img src="./docs/images/screenshots/dify-mimirq-http-workflow.png" alt="Dify HTTP 节点调用 Ragvia 检索接口并合并证据" width="1000" style="max-width: 100%; height: auto;"/>
  </a>
  <br/>
  <sub>真实 Dify HTTP 子链（已脱敏）：构造 JSON 请求 → HTTP 节点调用 Ragvia retrieval endpoint → 转换并合并知识证据。</sub>
</p>

<p align="center">
  <a href="./docs/images/screenshots/dify-mimirq-workflow.png">
    <img src="./docs/images/screenshots/dify-mimirq-workflow.png" alt="Dify 工作流通过区域路由接入八个 Ragvia 政务知识库" width="540" style="max-width: 100%; height: auto;"/>
  </a>
  <br/>
  <sub>真实 Dify Chatflow（已脱敏）：绿色知识检索节点通过 External Knowledge API 调用 Ragvia；点击查看原图。</sub>
</p>

Dify 标准外部知识库端点为 `POST /api/v1/integrations/dify/retrieval`，可选 `POST /api/v1/integrations/dify/conversation-turns` 回传答案、引用与会话标识。配置见 [`.env.example`](./.env.example)，部署前校验见 [readiness gate](./scripts/README.md)。

## 与主流平台的功能对比

| 功能维度 | **Ragvia** | [Dify](https://github.com/langgenius/dify) | [RAGFlow](https://github.com/infiniflow/ragflow) | [FastGPT](https://github.com/labring/FastGPT) | [AnythingLLM](https://github.com/Mintplex-Labs/anything-llm) | [LangChain](https://github.com/langchain-ai/langchain) |
|:---|:---|:---|:---|:---|:---|:---|
| **文档解析** | **30 种解析后端**：PDF、OCR、版式、表格、公式、VLM | Knowledge Pipeline；常见办公格式 | **DeepDoc**；复杂版式、MinerU / Docling | PDF、扫描件、表格转 Markdown | PDF、TXT、DOCX 等文档管道 | Document Loaders 与第三方集成 |
| **切块与治理** | 86 种切块策略 + 治理清洗工作台 + 可视化预览 | 通用、父子、Q&A 与可编排处理 | 模板化切块 + 可视化干预 | 自动、手工、Q&A 处理 | 自动分块 | Text Splitters；代码组合 |
| **检索 / 重排** | Milvus + 原生 BM25 / 稀疏 / ColBERT / RRF + 13 类重排 | 语义、全文、混合检索 + Rerank | 多路召回 + 融合重排 | 混合检索 + RRF + Rerank | 多种向量库检索 + 引用 | Retriever / Reranker 组件 |
| **企业本体与知识图谱** | **11 类企业本体建模/运行/Skill 包 + 知识库双向绑定** + KG 快照 | 通过工作流或外部服务接入 | 内建 GraphRAG | 通过工作流接入 | 通过 Agent / Tool 外接 | 自行组装图谱与语义层 |
| **评测 / 反馈闭环** | RAGAS、Golden 回归门禁、消融对比、反馈反哺、证据审计 | 运行日志与人工标注 | 检索测试与引用追溯 | 运行详情与检索调试 | 来源引用 | 需另接 LangSmith 或自建 |
| **安全与企业合规** | 文档 ACL + Security Trimming、RBAC、SCIM / SSO / SAML、PII 脱敏、审计 | Workspace 权限；企业版 SSO | 账号与 API 鉴权 | ABAC + RBAC；团队权限 | Docker 版多用户权限 | 由应用中间件实现 |
| **可视化工作流** | **无通用节点画布**；专注 RAG 治理、本体与调试工作台 | **核心能力**：Agent 节点编排 | Agent 与入库编排 | **核心能力**：Flow 节点编排 | No-code Agent Builder | 无内建产品 UI |
| **Dify 外部知识库** | **原生兼容 Dify External Knowledge API** | 原生消费 | 需 API 适配 | 需 API 适配 | 需 API 适配 | 自行实现适配器 |

> 对比描述的是各项目公开仓库与文档直接提供的能力表面，不是统一 benchmark；插件、商业版与后续版本可能变化。

## 真实场景验证

Ragvia 已用于**市级政务智能问答助手**，覆盖 7 个区域级 + 1 个市级知识库。2026-07-27 使用同一固定 800 题与真实自托管模型复测，五条链路最终均无失败：

<!-- 数据来源：artifacts/dify_4way_800_20260727/comparison_report.json、artifacts/dify_4way_800_20260727/summary_for_sharing.md 与 artifacts/changzhou_local_3model_800_20260727/summary.json；输入 SHA-256 5a4c67c42e8f8123774279d46af39ccc793da1b89fdea19a7359f63c8cb2fac2。 -->

| <sub>链路</sub> | <sub>成功执行</sub> | <sub>准确 / 部分准确 /<br>证据不足</sub> | <sub>准确率 / 可用率</sub> | <sub>证据覆盖</sub> | <sub>平均 / P50 / P95</sub> |
|:---|---:|---:|---:|---:|---:|
| <sub><b>Ragvia 检索直连</b></sub> | <sub><b>800 / 800</b></sub> | <sub><b>791 / 9 / 0</b></sub> | <sub><b>98.9% / 100%</b></sub> | <sub><b>99.5%</b></sub> | <sub><b>3.64s / 2.02s / 12.58s</b></sub> |
| <sub><b>真实 Embedding + Reranker + LLM</b></sub> | <sub><b>800 / 800</b></sub> | <sub><b>727 / 73 / 0</b></sub> | <sub><b>90.9% / 100%</b></sub> | <sub><b>99.7%</b></sub> | <sub><b>2.59s / 1.53s / 8.15s</b></sub> |
| <sub><b>Dify HTTP → Ragvia</b></sub> | <sub><b>800 / 800</b></sub> | <sub>514 / 223 / 63</sub> | <sub>64.3% / 92.1%</sub> | <sub>96.3%</sub> | <sub>13.15s / 12.93s / 17.33s</sub> |
| <sub><b>Dify External → Ragvia</b></sub> | <sub><b>800 / 800</b></sub> | <sub>502 / 232 / 66</sub> | <sub>62.7% / 91.7%</sub> | <sub><b>99.7%</b></sub> | <sub>12.14s / 11.17s / 23.49s</sub> |
| <sub><b>Dify 原生知识库</b></sub> | <sub><b>800 / 800</b></sub> | <sub>309 / 287 / 204</sub> | <sub>38.6% / 74.5%</sub> | <sub>83.8%</sub> | <sub>13.67s / 11.34s / 29.55s</sub> |

> 完整评测方法、指标口径与历史复测见 [docs/benchmarks/changzhou_dify.md](./docs/benchmarks/changzhou_dify.md)。

## 部署方式与文档索引

| 方式 | 命令 / 文档 | 说明 |
|:---:|:---|:---|
| **标准 + 前端（推荐）** | `make up-web` | 自动初始化本地配置并启动完整 Web + API + 基础设施栈 |
| **标准后端栈** | `make up` | Postgres + Milvus + Etcd + MinIO + Redis + API + Worker |
| **API/Worker 模式** | `make up-lite` | 共享 Milvus，关闭对象存储，不含前端 |
| **源码开发模式** | `make infra-up` | 仅启动基础设施，前后端在主机热更新运行 |
| **Helm / Kubernetes** | [Helm 部署指南](./docs/deployment/helm.md) | 生产级部署，含 HPA、PDB、CronJob、PrometheusRule |
| **完整文档目录** | [docs/README.md](./docs/README.md) | 解析、切块、检索、企业本体、ACL、SSO、评测与运维全索引 |

常用专题指南：[切片预览](./docs/guides/chunk_preview.md) · [企业本体规范](./docs/development/enterprise_ontology_spec.md) · [知识图谱](./docs/guides/knowledge_graph.md) · [文档 ACL](./docs/guides/document_acl.md) · [Milvus 全文检索](./docs/guides/milvus_bm25.md) · [检索排障](./docs/guides/retrieval_debugging.md) · [SAML SSO](./docs/guides/saml_sso.md) · [运维手册](./docs/deployment/runbook.md)

## 开发自检

```bash
# 完整自检（后端 lint/test + 前端 lint/test）
make enterprise-checks

# 仅后端
make verify && make test

# 仅前端
cd web && pnpm lint && pnpm test

# 浏览器核心路径冒烟
make test-core-browser-smoke

# 知识库核心闭环门禁（将已注册账号写入本地 .env 的 MIMIRQ_SMOKE_IDENTIFIER / MIMIRQ_SMOKE_PASSWORD）
make core-e2e
```

## 路线图

- [x] Ragvia 暖纸企业工作台与 88 枚统一矢量图标体系
- [x] 企业本体建模、固定版本运行、问数/生成 Skill 包与知识库双向绑定闭环
- [ ] 同知识库多份增量 Excel/CSV 表格自动汇聚至统一对象主表
- [ ] 更多数据源连接器（Confluence / S3 / Notion）
- [ ] 跨语言检索与统一 LLM-as-Judge（G-Eval + Self-Consistency）

> 功能请求与讨论见 [GitHub Issues](https://github.com/skygazer42/MimirQ/issues)。

## 参与贡献与许可证

- 贡献代码或提交建议前请阅读 [CONTRIBUTING.md](./.github/CONTRIBUTING.md)，本地开发见 [快速开始](./docs/quickstart.md)。
- 本项目采用 [Apache License 2.0](LICENSE)，第三方归属声明见 [NOTICE](NOTICE)。默认 PDF 解析路径涉及 PyMuPDF（AGPL-3.0 / 商业双授权），如需宽松协议请切换 `pypdf` / `pdfplumber`。

## 致谢与友情链接

[Dify](https://github.com/langgenius/dify) · [RAGFlow](https://github.com/infiniflow/ragflow) · [FastAPI](https://fastapi.tiangolo.com/) · [LangChain](https://langchain.com/) · [LangGraph](https://langchain-ai.github.io/langgraph/) · [Milvus](https://milvus.io/) · [Next.js](https://nextjs.org/) · [PostgreSQL](https://www.postgresql.org/) · [RAGAS](https://docs.ragas.io/) · [PyMuPDF](https://pymupdf.readthedocs.io/) · [MinerU](https://github.com/opendatalab/MinerU) · [Tailwind CSS](https://tailwindcss.com/) · [shadcn/ui](https://ui.shadcn.com/) · [LINUX DO](https://linux.do)
