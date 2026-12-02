# 三品牌合金车图鉴执行计划

**设计文档:** spec-design.md
**目标:** 真实数据、独立页面、缓存与完整浏览交互。

### Task 1: 数据采集
**涉及文件:** backend/app/sources/diecast.py、scripts/collect_diecast.py、backend/data/diecast-catalog.json
**执行步骤:**
- [x] 实现三个官网解析与可恢复的低频采集，排除无关产品；保存真实数据快照及覆盖报告。
**检查步骤:**
- [x] `python -m pytest backend/tests/test_diecast_sources.py -q`：解析、排除规则、原图映射与日期语义正确。

### Task 2: 读取及缓存
**涉及文件:** backend/app/diecast.py、backend/app/api.py
**执行步骤:**
- [x] 添加独立读取 API、筛选分页及受限图片缓存，启动后台预热。
**检查步骤:**
- [x] `python -m pytest backend/tests/test_diecast.py -q`：身份、鉴权、筛选、分页和缓存通过。

### Task 3: 品牌页面
**涉及文件:** backend/preview/diecast.html、diecast.js、diecast.css、catalog-branding.js
**执行步骤:**
- [x] 添加导航、独立品牌主题、筛选分页、详情图库和大图查看，URL 保留浏览状态。
**检查步骤:**
- [x] `node --check backend/preview/diecast.js`：语法通过；Playwright 桌面和手机完成浏览流程。

### Task 4: 清晰多美卡照片
**涉及文件:** backend/app/tomica_extra_packaging.py、backend/data/tomica-clear-photos.json、backend/preview/app.js
**执行步骤:**
- [x] 精确核对同款同涂装照片，加入详情并保留旧版本资料。
**检查步骤:**
- [x] `python -m pytest backend/tests/test_tomica_extra_packaging.py -q`：既有包装封面不回归；检查新图像尺寸。

### Task 5: 验收及发布
**执行步骤:**
- [x] 记录采集统计与限制，更新 CHANGELOG，检查差异并推送 main。
**检查步骤:**
- [x] 运行相关 API、鉴权、搜索和包装回归；Playwright 验证三品牌搜索筛选、分页、详情、关闭状态、图片放大及移动布局。
- [x] 查询线上新 API 和页面，记录实际部署结果；未部署时如实说明。
  - 2026-12-02：Mac 更新器记录 UPDATE_OK f0599b58，健康检查与容器文件校验通过；转发入口新图鉴 API 已返回 200 / 1310，继续核对三品牌、原图和公网页面。
