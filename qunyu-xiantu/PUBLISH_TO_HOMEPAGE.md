# 发布到个人主页（`Belle12345798/Belle12345798.github.io`）

目标：游戏出现在 **<https://belle12345798.github.io/qunyu-xiantu/>**，并在 **<https://belle12345798.github.io/>** 的「关于我」页面有一段醒目的入口。

个人主页是 al-folio（Jekyll）站点。为避免动到它的主题与构建配置，游戏使用 `dist/qunyu-xiantu/` 里的**平铺静态版**，放在仓库的独立子目录 `qunyu-xiantu/`；**不要**把本项目根目录的 `index.html`、`.github/workflows/pages.yml`、`.nojekyll` 或 `_config.yml` 上传到主页仓库根目录。

## 需要放进主页仓库的内容

| 本地路径 | 主页仓库里的路径 | 说明 |
|---|---|---|
| `dist/qunyu-xiantu/` 里的全部文件 | `qunyu-xiantu/` | 平铺版游戏：`index.html`、3 个 css、6 个 js、`favicon.svg`、截图、README、LICENSE |
| `dist/personal-site/about.md` | `_pages/about.md` | 在原「关于我」内容之后加入「代数修仙小游戏：《群玉仙途》」一段与试玩链接；其余内容原样保留 |

`dist/qunyu-xiantu/` 由 `node tools/build-pages.mjs` 生成，每次修改源码后重新运行即可。

## 方法一：用 GitHub 网页上传（不用装 Git）

1. 打开主页仓库：<https://github.com/Belle12345798/Belle12345798.github.io>
2. 先创建文件夹：**Add file → Create new file**，文件名填 `qunyu-xiantu/README.md`，内容随便写一行「群玉仙途」后点 **Commit changes… → Commit changes**。这会在仓库里创建 `qunyu-xiantu/` 目录。
3. 打开上传页：<https://github.com/Belle12345798/Belle12345798.github.io/upload/main/qunyu-xiantu>
   - 把 `dist/qunyu-xiantu/` 里的**所有文件**（不要拖 `dist` 目录本身，拖它里面的文件）拖进上传区域；或点「choose your files」全选这些文件。
   - 等文件列表出现后，Commit message 填 `Add 群玉仙途 algebra cultivation mini-game`，点 **Commit changes**。
   - 如果一次上传失败，可以把 `title.webp / battle.webp / codex.webp` 和 `README.md` 拆成第二批再传；游戏运行只需要 `index.html`、三个 css、六个 js 和 `favicon.svg`。
4. 更新主页入口：
   - 打开 <https://github.com/Belle12345798/Belle12345798.github.io/upload/main/_pages>
   - 把 `dist/personal-site/about.md` 拖进去（同名文件会被覆盖），Commit message 填 `Add link to Qunyu Xiantu mini-game`，提交。
5. 等待 1–3 分钟让 GitHub Pages 重新构建，然后打开 **<https://belle12345798.github.io/qunyu-xiantu/>** 检查；也可以在主页「about」页看到新的「代数修仙小游戏」一节。

> 提示：GitHub 网页上传页支持一次选多个文件，也支持拖入整个文件夹（会保留文件夹结构）。如果网络对 github.com 的连接不稳定（常见于 `ERR_CONNECTION_RESET`），刷新重试、换网络，或直接用方法二。

## 方法二：本地 Git 命令

```powershell
git clone https://github.com/Belle12345798/Belle12345798.github.io.git
cd Belle12345798.github.io

# 在主页仓库根目录下：将 dist 中的平铺文件放进新目录
New-Item -ItemType Directory -Force qunyu-xiantu | Out-Null
Copy-Item -Recurse -Force <本项目路径>\dist\qunyu-xiantu\* qunyu-xiantu\
Copy-Item -Force <本项目路径>\dist\personal-site\about.md _pages\about.md

git add qunyu-xiantu _pages/about.md
git commit -m "Add 群玉仙途 mini-game and homepage link"
git push origin main
```

## 上传后检查清单

- [ ] `https://belle12345798.github.io/qunyu-xiantu/` 打开是标题页（墨绿色山水与「群玉仙途」大字）
- [ ] 进入后「开始试炼」可以进入第一关，点卡牌、撤回、求签、天机盘、道典均正常
- [ ] 首页 <https://belle12345798.github.io/> 能看到「代数修仙小游戏：《群玉仙途》」和「立即试玩」链接
- [ ] 原有导航、文章、头像等主页内容没有变化
- [ ] 仓库 Actions 里 Pages 部署成功（如失败可看日志；一般是误把本项目的 Jekyll 配置或根 index.html 传到了主页仓库根目录）

如果上传后 `/qunyu-xiantu/` 返回 404 或样式丢失：确认上传的是 **平铺版**（`index.html` 与 `base.css / title.css / game.css / structures.js / content.js / engine.js / visuals.js / audio.js / app.js` 都在 `qunyu-xiantu/` 下一级），并且路径大小写一致。等待 Pages 构建完（几分钟）再刷新。
