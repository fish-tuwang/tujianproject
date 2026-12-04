# MINI GT、比美高、风火轮及 AUTOart 图鉴

## 入口与数据

- `/preview/diecast.html?catalog=minigt`
- `/preview/diecast.html?catalog=bburago`
- `/preview/diecast.html?catalog=hotwheels`
- `/preview/diecast.html?catalog=autoart`

沿用原站登录和单会话限制。普通图鉴账号可以浏览，不增加机器人控制面板权限。数据快照位于 `backend/data/diecast-catalog.json`，不变更现有数据库结构。

2026-12-02 首轮：MINI GT 1,310 款、Bburago 197 款、Hot Wheels 629 款。按官网商品身份区分涂装与套装，不用车名模糊合并。MINI GT 覆盖官网 Full Collection、KAIDO HOUSE、地区限定、Limited Edition 和套装索引；Bburago 为官网商店；Hot Wheels 为 Mattel Collectors 目录，**不是历年基础款全量**。范围和失败页保存在快照 coverage 中。

官网没有明确标注的发售日期不以网页上传日期、车辆年份或 SKU 推算；价格保留官网币种。页面不展示来源跳转，但快照保留来源用于后续核对。

## 再次采集

在仓库根目录执行（每次更新用新的缓存目录，旧目录仅用于断点续采）：

```sh
python scripts/collect_diecast.py --cache artifacts/diecast-crawl-YYYYMMDD
```

如需在开发端预抓全部 MINI GT 详情图库，加 `--details`。否则启动后后台逐步补齐，用户打开未预抓条目时也会即时采集对应商品页。HTML 请求每主机至少间隔两秒，不绕过登录或验证。

采集完检查 coverage、身份去重和图片允许域，再提交快照并推送。Mac 自动更新会同步快照，无额外宿主安装步骤。本次不改变原多美卡／高达定时任务，也不为三个新品牌增加未约定的周期。

## 缓存与日志

缓存位于现有 `artifact_dir/diecast` 持久目录，按 URL SHA-256 保存。源 URL 只能来自登记的制造商快照或对应 MINI GT 详情页；原图保留原始字节，列表使用 MINI GT 原有封面或官网 CDN 提供的 640px 缩略图，详情保持完整原图。接口读取 Redis 和磁盘缓存。启动后先交错预热三个品牌封面，再继续详情图库；首次缓存未完成时仍可能有冷加载。外部图片失败返回 502，不写入伪图或坏文件。

采集相关事件写入既有 collection 审计日志：`diecast_cover_failed`、`diecast_covers_warmed`、`diecast_detail_failed`、`diecast_gallery_failed`、`diecast_warm_finished`。重复启动会复用已缓存文件。

多美卡清晰照片清单位于 `backend/data/tomica-clear-photos.json`，目前补充同涂装的 2001 年第35届东京车展 No.4 五十铃117 Coupe：9张600×450实拍，对比旧图200×150。精确绑定车型和版本10-2-21；其他涂装不替换。

## 官网标识

新增图鉴导航与 favicon 使用官网公开标识原文件：MINI GT 的 `img/logo_3.svg`，Bburago 的 Shopify `Logo_1.svg`，Mattel 的 `Logo-HW_2x` PNG。白色标识使用深色底，不重绘为其他商标。

## AUTOart 独立目录

2026-12-02 从 AUTOart 欧洲官网公开 WooCommerce Store API 采集全部10页960个商品，按官方 modelcars 分类收录879款汽车，排除81个配件和周边；756款有图库，共13,617张原图引用。另123款预告车没有官方照片，保留名称、编号及状态，图片留空，不使用厂家占位图或其他车型照片。包括传统合金、Composite 和各比例车款，不按材质排除。官网未明确提供材质、价格或发售日期时留空，不把零价占位值当作免费商品，也不推测上传年月为发售日期。

数据独立保存在 `backend/data/autoart-catalog.json`，不覆盖前三个品牌快照。刷新命令：

```sh
python scripts/collect_autoart.py --cache artifacts/autoart-crawl-YYYYMMDD
```

页面沿用现有登录和缓存。新增图片仅允许 `https://autoartmodels.de/wp-content/uploads/`；列表用官网缩略封面，详情用结构化图库原图。导航标识和 favicon 均使用官网公开的 `favicon.png`，保留官方图形。数据覆盖欧洲官网当前可访问目录，并不代表 AUTOart 历年所有车型。

## 风火轮年份口径

用户确认按官网上架年份浏览。`published_at`、`published_date`、`published_year` 来自 Mattel 商品接口的 `published_at`，与原 `release_year` 分开保留。索引、卡片年份、分页筛选和默认倒序使用官网上架时间；详情明确标为“官网上架日期”。2026年221款、2025年166款、2024年85款、2023年106款、2022年30款、2021年21款。原始发售年份、名称中的真车年份及其他品牌数据不改。

## 其他合金车年份索引

比美高197款使用官方 Shopify published_at：2026年103款、2025年94款。AUTOart 879款使用官方 WordPress 产品发布字段 date/date_gmt，按同一产品 ID 和完整链接核对；2020年的647款是官网建档年份，不代表实车或模型首次发售年。两者索引与详情明确为官网上架年份/日期，保留原发售字段不改。MINI GT 全球官网无公开上架日期，继续保留未标注年份，不用图片上传路径、零售商预售日期或实车年份替代。

## MINI GT 全栏目交叉核对（2026-12-04）

按官网导航动态发现49个汽车栏目，逐页检查285页，包括品牌、007、IMSA、SUPER GT、KAIDO HOUSE、地区限定、Limited Edition及套装；排除Accessories、QubeCarz人偶和MGTAC配件。原先五个总目录之外发现32款，只出现在品牌/联名分栏，补齐后共1342款。保留原有1310款及其发售年份、价格和缓存照片；其他品牌826条不变，AUTOart独立快照不变。限定类型现为地区限定213款、其他限定23款。

MGT00951原已收录。新增中文/组合搜索，支持`951`、`EVA`、`新世纪福音战士`、`丰田 Supra`及`951 EVA`；原始官方车名不改。EVA只按独立缩写识别，避免把Elfyn Evans等姓名当作联名。已缓存的详情品牌若误为Full Collection/Regional Exclusive Items等目录名，恢复车型品牌并保留图片。951补齐官网3张详情原图；新增32款详情编号逐一核对，图库不混用近似车型。

在开发仓库执行独立补采（不会重新采集其他品牌）：

```sh
python scripts/collect_minigt.py --cache artifacts/minigt-crawl-YYYYMMDD
```

每次新采集使用新的缓存目录，中断可复用本次目录续跑；成功后原子更新快照，审计明细写入缓存目录的audit.json。范围是官网当前公开目录，无法确认的已下架历史产品不推测生成。Mac继续通过已部署的GitHub更新器读取backend快照。

补充封面检查：MGT01382、MGT00582、MGT00804的列表图链接在Mac获取失败，改用同一官方详情页已核对编号的首张原图；对应原图已在线验证200并缓存。独立采集器对新增记录优先使用详情原图作为封面。
