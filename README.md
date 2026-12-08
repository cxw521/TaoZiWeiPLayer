# 🍑 桃子味 MKOnlinePlayer（TaoZiWeiPLayer）

基于 [MKOnlinePlayer v2.3](https://github.com/mengkunsoft/MKOnlinePlayer) 二次开发的在线音乐播放器，修复了原版若干缺陷，并将后端从 PHP 迁移到 **Python（FastAPI）+ [musicdl](https://github.com/CharlesPikachu/musicdl)**，实现多音源在线搜索与播放。

> **🔗 演示站：https://music.taoziwei.com**
>
> **GitHub：https://github.com/cxw521**

---

## 项目简介

MKOnlinePlayer 是一款 Web 音乐播放器，支持网易云、QQ、酷狗、咪咕、千千等多个音乐源的在线搜索与播放。本仓库在 v2.3 原版基础上进行二次开发：修复歌单面板、滚动条等交互问题，完善版权信息，并用 Python 服务替换原 `api.php` 后端，无需 PHP 环境即可运行。

## 功能特性

- 🎵 多音乐源在线搜索 / 播放 / 下载（网易云、QQ、酷狗、咪咕、千千）
- 📜 歌词同步滚动、封面与背景模糊、播放历史记录
- 📋 「我的歌单」管理、排行榜、播放列表、搜索热词、用户歌单
- 📱 移动端适配（`small.css`）
- 🔌 前后端接口契约与 `api.php` 完全一致，前端零改动即可切换

### 二次开发改动

- 修复「我的歌单」面板空白问题（mCustomScrollbar 重复初始化导致内容被移除）
- 修复歌单卡片贴左、不居中的布局问题
- 修复自定义滚动条自动隐藏导致的「闪屏」问题（滚动条常驻显示）
- 版权信息统一为「桃子味 taoziwei.com」，页脚加入 GitHub 图标链接
- 接入 [51.la](https://www.51.la) 网站统计
- 用 Python 服务替换 `api.php`，接入 musicdl 多音源（详见下文）
- 修复中文搜索乱码（按 UTF-8 解析原始请求体）
- 修复 `artist` 字段数组 / 字符串兼容问题

## 代码框架（目录结构说明）

```
TaoZiWeiPLayer
├── index.html                # 单页入口：页面骨架、各面板 DOM、资源引用、51.la 统计代码
├── api.php                   # （旧）PHP 后端：按 source/types 参数转发到 Meting 各音乐源接口
├── web.config                # IIS 伪静态配置（Linux/Nginx 环境可忽略）
│
├── server/                   # Python 后端（推荐）
│   ├── app.py                # FastAPI 应用：实现 api.php 的 types 契约 + 静态资源托管
│   └── sources.py            # 音源适配：NeteaseSource（原生）+ MusicdlSource 子类
├── requirements.txt          # Python 依赖
├── start.sh                  # 一键启动脚本（自动建 venv、装依赖、启动服务）
│
├── css/
│   ├── player.css            # 播放器主样式（含歌单居中、滚动条常驻等修复）
│   ├── small.css             # 移动端 / 小屏响应式适配
│   └── jquery.mCustomScrollbar.min.css   # 第三方：自定义滚动条插件样式
│
├── js/
│   ├── player.js             # 播放器核心逻辑：播放/暂停/切歌、进度、歌词、版权控制台信息
│   ├── functions.js          # 面板交互：歌单/排行榜加载、滚动条初始化(initBoxScroll)
│   ├── musicList.js          # 搜索结果 / 歌单列表渲染
│   ├── lyric.js              # 歌词解析与逐行滚动
│   ├── ajax.js               # 请求封装（统一调用 api.php）
│   ├── jquery.min.js         # 第三方：jQuery
│   ├── jquery.mCustomScrollbar.concat.min.js  # 第三方：mCustomScrollbar 3.1.5
│   └── background-blur.min.js                 # 第三方：背景模糊
│
├── plugns/
│   ├── Meting.php            # （旧）音乐源解析核心（@metowolf/Meting）
│   ├── layer/                # 第三方：layui layer 弹层组件
│   └── killie/               # IE 内核浏览器提示页
│
└── images/                   # 背景图、默认封面、功能图标等静态资源
```

## 后端方案

前端 `js/ajax.js` 统一请求 `api.php`，接口契约固定为 `types=search|url|pic|lyric|playlist|toplist|personalized|searchhot|userlist`。仓库提供两套可互换的后端：

### 方案一：Python + musicdl 版（推荐）

基于 [musicdl](https://github.com/CharlesPikachu/musicdl) 的多音源能力，用 FastAPI 重写后端，**无需 PHP、无需单独部署 NeteaseCloudMusicApi**，一个进程同时提供接口与静态资源：

- 网易云：原生 weapi/eapi 实现（搜索、播放直链、封面、歌词、歌单、排行榜、推荐、热词、用户歌单）
- QQ / 酷狗 / 咪咕 / 千千：复用 musicdl 的搜索与官方解析，按需惰性解析播放直链

```bash
cd TaoZiWeiPLayer
./start.sh            # 首次会自动创建 .venv 并安装依赖，默认监听 8000 端口
# 或指定端口
PORT=8080 ./start.sh
```

启动后访问 `http://127.0.0.1:8000/` 即可。前端无需改动，`mkPlayer.api` 保持 `api.php` 即可命中 Python 服务。

生产环境可用 Nginx 反向代理到 8000 端口：

```nginx
location / {
    proxy_pass http://127.0.0.1:8000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
}
```

> 说明：酷狗、千千等部分歌曲为 VIP 版权，直链可能为空，属正常现象；网易云、QQ、咪咕对免费曲目解析稳定。

### 方案二：PHP 版（原版，保留）

1. 将全部文件上传至支持 **PHP** 的 Web 服务器（如宝塔 Nginx/Apache + PHP）根目录；
2. 后端解析依赖 `plugns/Meting.php`，前端通过 `js/ajax.js` 请求 `api.php` 获取数据；
3. 网易云音乐源需要本地运行 [NeteaseCloudMusicApi](https://github.com/Binaryify/NeteaseCloudMusicApi) 服务（默认 `http://127.0.0.1:3001`，可在 `api.php` 顶部 `NCM_API` 常量修改）；
4. 酷狗 / 百度源暂不支持 HTTPS（源码中已按源自动处理），站点启用 HTTPS 时可用网易云源；
5. 修改 `css/player.css`、`js/player.js` 等资源后，记得同步更新 `index.html` 中对应的 `?v=` 版本号以刷新浏览器缓存。

## 版权与免责声明

- 本播放器基于 [MKOnlinePlayer v2.3](https://github.com/mengkunsoft/MKOnlinePlayer)（作者 mengkun，[mkblog.cn](http://mkblog.cn)）二次开发，并感谢 [@metowolf](https://github.com/metowolf) 提供的 Meting.php 与 [@CharlesPikachu](https://github.com/CharlesPikachu) 提供的 musicdl。
- ⚠️ **本仓库代码仅供测试与个人学习使用，严禁用于商业用途，严禁传播与二次分发。**
- 站点所播放的音乐内容版权归各音乐平台及原作者所有，请通过正规渠道收听、下载音乐；若本站内容侵犯了您的权益，请联系站长删除。

---

© 桃子味 taoziwei.com · [GitHub: cxw521](https://github.com/cxw521)
