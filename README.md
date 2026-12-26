# Myune 插件仓库

此仓库提供 [Myune Android](https://github.com/baishu136/myune_music_android) 可导入的插件、对应源码及[在线更新目录](catalog.json)。

## 安装与更新

- Android 487 起，进入「设置 → 高级 → 插件」，点「在线插件」检查版本。选择安装或更新并核对权限。首次安装后手动启用。
- Android 486 可下载下表中的文件，在插件管理页手动导入。覆盖导入时如需保留旧数据，请在确认来源可信后勾选「保留收藏和设置」。
- 插件由 Myune 社区适配，独立于原项目。使用前请阅读每个插件的权限及域名声明。

| 插件 | 使用位置 | 手动下载 |
| --- | --- | --- |
| [SPW Lyrics](plugins/SPW-Lyrics) | 播放页 → 歌词源。四平台歌词匹配、预览、单曲绑定和偏移 | [2.0.1](https://raw.githubusercontent.com/baishu136/myune_plugins/main/packages/myune.port.spw-lyrics/2.0.1.myune-plugin) |
| [Salt Extend Online](plugins/Salt-Extend-Online) | 音乐库 → 搜索。在线目录、收藏、音质和播放队列 | [2.0.1](https://raw.githubusercontent.com/baishu136/myune_plugins/main/packages/myune.port.salt-extend-online/2.0.1.myune-plugin) |

SPW Lyrics 将曲名、歌手、搜索词和匹配标识发送给查询的歌词来源。在线音乐根据所选平台发送关键词或曲目标识，酷狗沿用第三方服务 music.api.hoilai.cn。封面按需从声明的图片域名获取。网络、地区及平台授权会影响结果。只有支持匿名访问的完整 HTTPS 音轨可在应用内播放，Apple Music 和 B 站视频通过平台页面打开。仓库不提供音频、歌词或账号凭据。

## 维护版本

1. 在 `plugins/<目录名>/` 维护 `manifest.json`、`plugin.js`、`LICENSE` 和 `release.json`。插件 ID 保持不变，版本号使用三段非负整数。将许可正文保留在脚本中。
2. 变更插件包时递增版本号，在 release.json 填写最低宿主构建号、简介和更新说明。使用 Python 3 运行 `python build.py` 生成版本包和目录。已有版本包不可覆盖。
3. 执行 `python build.py --check` 校验目录和源码一致性，并在兼容宿主测试安装与升级。将源码、版本包、目录和下载链接一同提交到 main。客户端从固定仓库读取目录，按 ID 和版本拼接相对路径，并比对大小、SHA-256 和包内信息。
4. 摘要校验用于识别损坏和版本不一致。目录和包来自同一个仓库，没有独立作者签名。合并变更前须审查源码、域名和权限。

## 来源与许可

- SPW Lyrics 依据 [GaBoron/SPW-Lyrics](https://github.com/GaBoron/SPW-Lyrics) 的匹配器和歌词来源适配逻辑移植，保留 [MIT 许可及版权声明](plugins/SPW-Lyrics/LICENSE)。
- Salt Extend Online 依据 [YGHFv/Salt-Extend-Online](https://github.com/YGHFv/Salt-Extend-Online) 的目录和媒体映射逻辑移植，致谢 NeriPlayer、kgka Music，按 [GPL v3](plugins/Salt-Extend-Online/LICENSE) 提供。包内包含未压缩 JS 源码与清单，本仓库提供构建脚本及源文件。
