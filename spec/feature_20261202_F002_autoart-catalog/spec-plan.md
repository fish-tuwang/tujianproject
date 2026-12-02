# AUTOart 图鉴实施计划

**设计文档:** spec-design.md

### Task 1: 采集
- [x] 新增官网 AUTOart 解析及独立采集命令，保存真实快照、编号、封面、图库、比例及可核实的材质。
- [x] 运行 `python -m pytest backend/tests/test_autoart.py -q`，确认排除配件、保留车款、日期不推测及图库不串图。

### Task 2: 接口与缓存
- [x] 将 AUTOart 加入既有只读图鉴投影和图片允许域，保留独立封面和原图，必要时即时补采详情。
- [x] 运行新模块与既有图鉴 API、图片缓存和鉴权测试，确认隔离和回归。

### Task 3: 页面
- [x] 新增 AUTOart 导航、官网图标、独立主题及材质显示，保留现有居中关闭按钮。
- [x] 执行 Node 语法检查与 Playwright 电脑/手机搜索、筛选、分页、详情、关闭及放大检查。

### Task 4: 发布
- [ ] 更新 CHANGELOG、核查差异并推送 GitHub main。
- [ ] 核对 Mac 接口数量、图片、正式页面和鉴权；区分已推送与实际生效。
