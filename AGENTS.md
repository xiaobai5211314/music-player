# 音乐播放器 项目规范与架构 (AGENTS.md)

## 1. 项目定位与服务信息
- **项目名称**：全网解析在线音乐播放器
- **独立二级域名**：`https://music.21212121.xyz`
- **技术栈**：HTML5 / CSS3 / JavaScript / Meting API
- **静态资源 CDN 加速**：
  - 核心第三方依赖库（jQuery、Layer 弹窗、mCustomScrollbar 自定义滚动条、background-blur 背景模糊引擎）全量迁移至多吉云 CDN：`https://guzhicdn.21212121.xyz/asite/assets/vendor/music/`。
- **生产服务器根目录**：`/www/wwwroot/music.21212121.xyz/`
- **自动化部署**：通过 GitHub Actions 联动，代码提交至 `main` 分支后自动同步至生产环境。

## 2. 核心架构与功能说明
基于 MKOnline 与全网音源解析的轻量级在线音乐播放器，支持歌词同步高亮、高斯模糊唱片背景、个性歌单及移动端自适应。
- **高可用音源解析架构**：
  - 后端多级直连 + 自动跨平台切源：网易云优先无损 FLAC -> 标准 MP3 -> 官方 outer 兜底；当遇到 VIP 版权无有效音频时，自动跨平台检索酷我/酷狗高品质公开流补齐。
  - 同源流中继代理（`backend.php?types=stream`）：解决浏览器 Mixed Content 阻断及第三方平台防盗链拦截。
  - 健壮播放器错误处理：遇到音源缺失或播放阻断时主动切源，全网无源时自动气泡提示并平滑切至下一曲，杜绝界面假死。
- **品牌与导航集成**：
  - PC 端顶栏（`pc.php`）与移动端顶栏（`m.php`）均统一集成优雅高质感品牌胶囊导航（`xb-brand-pill-container`），提供指向个人主博客（`https://21212121.xyz`）与站群全景导航（`https://nav.21212121.xyz`）的无缝直达能力。

## 3. 规范与维护约定
- **单一规则源**：遵循本 `AGENTS.md`，严禁新增冗余规则文件。
- **自适应要求**：必须保持移动端（竖屏/横屏）与桌面端良好排版，触控目标不小于 44px。
- **整洁契约**：禁止提交备份脚本（*.bak、*.old），提交前确保本地与线上代码同步。
- **搜索回归**：运行 `node --test tests/search.test.js` 验证短页翻页、超时重试与切换关键词。

## 4. 相关文档
- [README.md](./README.md)
