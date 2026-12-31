# 弦间 · 网页钢琴

[在线演奏](https://weepwood.github.io/Piano-Studio/) · [400 首曲谱及乐章](曲目清单.csv) · [原创乐谱下载](originals/) · [本地运行](#构建与运行) · [音源和版权说明](#音源谱本和第三方声明)

**v1.9.0**　中文、免登录的网页钢琴。内置曲库、钢琴音源和谱本均随包提供。自动演奏使用实时调度的独立钢琴单音，可随时变速、分手和跟弹。单文件版直接用浏览器打开即可。

## 自动演奏和手弹的音色

点钢琴上方的「Yamaha C5」打开演奏设置，选择「细腻 · 5 层」或「完整 · 16 层」。这两种模式提供三个独立的滑块。

| 控制 | 默认值 | 作用 |
| --- | ---: | --- |
| 琴弦共鸣 | 58% | 长音与手弹踩踏板时的附加共鸣 |
| 手弹机械声 | 8% | 鼠标、触控、电脑键盘或 MIDI 输入时的松键和踏板动作声。设为 0 可静音这些动作 |
| 自动演奏机械声 | 0% | 控制短音结束时附加的松键录音。自动演奏不播放踏板动作录音 |

两种演奏方式可同时使用。关闭动作声保留钢琴起音、制音衰减、延音和空间混响。「轻量 · 1 层」和「标准 · 3 层」不使用额外的机械声与共鸣采样。外接 MIDI 输出时音色由外部乐器决定。

勾选「在本机记住设置和收藏」可分别保存两个机械声滑块。同一存储位置读到旧版设置时，自动演奏的机械声归零，手弹机械声取旧值与 8% 中较低的一项。旧版已经关掉机械声的用户会继续静音。若浏览器为不同的 HTML 文件分配独立存储空间，请按下文的本地曲库说明迁移自有曲谱。

## 音符瀑布

首次打开默认显示「瀑布流」。点金色播放键，跟着音条下端按键，上端到达时松手。左手为暖金，右手随场景变色，自己按下的琴键是浅紫色。点音条可跳到对应时间。两侧声部按乐轨标记分色，未标注的乐轨以中央 C 为分界，仅作提示。点「练习谱」可以切回五线谱。

右上角的「极光」菜单可切换暮色和纯净场景。「纯净」关掉装饰背景与粒子。点四角图标进入沉浸模式，点同一位置或按 Esc 退出。开启系统减少动态效果后保留节奏引导，关闭拖尾和飞散粒子。在设置中勾选「在本机记住设置和收藏」后，视图与场景会一起保存。单独导入 MIDI 时默认使用瀑布流。

默认按整首曲子的音域排布琴键。手机上点「放大」切换到适合手动弹奏的局部键盘，点「适配」恢复。关闭设置中的自动跟随后，可手动选择固定音区。屏幕外的音符仍会发声。速度、场景、曲库筛选与设备菜单支持方向键移动、回车选择、Esc 关闭。

## 第六滴雨 · 第四版

在线独立展示页与顶部入口已撤除。在「曲谱库 → 原创 12」搜索「第六滴雨」，点击绿色播放键，或选中曲名后用主站钢琴演奏。通过「段落」菜单跳到叩窗、汇流、两道水痕、受阻、越过木棱、开窗、檐下。第 55 小节进入「开窗」，点「原谱」可查看第 4 页。

[双手钢琴谱](public/scores/sixth-raindrop.pdf) · [演奏 MIDI](public/scores/sixth-raindrop.mid) · [仓库创作记录](docs/creative/sixth-raindrop.md)

作品为 D 大调、6/8 拍，共 72 小节、650 次起音。五页双手谱按每页最多 16 小节排版。运行 `python3 scripts/originals/raindrop.py` 可从第四版 JSON 重制原谱，并原样复制 MIDI。脚本使用 Python、fontTools、项目内 Bravura 字体与系统 Noto Sans CJK Regular。使用 `--check` 可复核文件。

在线版仍用「演奏设置 → 离线保存」。重存期间需额外存储空间。下载失败时保留原有完整缓存，恢复网络或释放空间后可再次保存。版本更新后请重新保存。手动「清除离线缓存」会移除本站已保存的版本。

## 前两辑原创曲修订版

打开「曲谱库 → 原创 12」，点右侧播放键。想先听主旋律，可以选「右手」，再切回「双手」。点「听副歌」进入第一遍，点「听第二遍」进入再现。原有 11 个曲目标识保持不变。旧版单文件仍可独立使用。

这次保留两辑原有主题，让每句有自然的收束。左手先给出低音，再在右手换气时作答。连续的右手短音改为手指连奏，延音信息主要写入伴奏通道。现在所有曲目都按同一设置控制机械声。

[修订版作曲与制谱脚本](scripts/originals/revised/)读取前两辑原稿，重新组织旋律、伴奏、速度和踏板。安装 mido 1.3.3、Verovio 6.5.0、项目依赖和 Playwright 的 Chromium 后，进入 scripts/originals/revised，依次执行 `python3 score.py`、`python3 pages.py`、`python3 export.py`、`node print.mjs`。文件输出到当前目录，打包的乐谱原件保持不变。PDF 字形与本机字体有关。

旋律写作参考 Berklee 关于[旋律动机与重复](https://online.berklee.edu/takenote/simple-tools-for-better-melodies/)和[乐句呼吸](https://online.berklee.edu/takenote/conjunct-disjunct-melody-basic-definitions/)的教学。伴奏先从低音和旋律开始，再补中间声部，参考 Yamaha 的[独奏编配方法](https://hub.yamaha.com/keyboards/k-how-to/how-to-transform-a-lead-sheet-into-a-performance/)和[踏板衔接教学](https://hub.yamaha.com/music-educators/instruments/piano/piano-pedagogy-pedaling/)。只借鉴方法，旋律来自本项目的两辑原稿。

## 晴雨之间

打开「曲谱库 → 晴雨之间 8」，点绿色播放键直接演奏。点曲名可以选曲，再按「听副歌」和「听第二遍」比较两次副歌。选中「专辑连播」后，从当前曲目顺序播到第八首。首张专辑《沿途有光》也有独立的连播顺序。两辑都可以变速、分手、切换到原谱并自动翻页。

| 曲目 | 风格 | 第一遍副歌 | 第二遍副歌 |
| --- | --- | --- | --- |
| [慢半拍的喜欢](public/scores/halfbeat.pdf) | 华语流行 | 0:44 · 第 17 小节 | 1:40 · 第 37 小节 |
| [逆风飞行社](public/scores/headwind.pdf) | 热血动漫 | 0:34 · 第 21 小节 | 1:22 · 第 49 小节 |
| [在雪停以前](public/scores/snowfall.pdf) | 浪漫抒情 | 0:35 · 第 17 小节 | 1:45 · 第 49 小节 |
| [巷口的桂花糖](public/scores/osmanthus.pdf) | 华语国风流行 | 0:27 · 第 17 小节 | 1:02 · 第 37 小节 |
| [猫咪失重了](public/scores/catwalk.pdf) | 轻喜剧动漫 | 0:33 · 第 17 小节 | 1:15 · 第 37 小节 |
| [第七封未读](public/scores/unread.pdf) | 华语流行 · R&B | 0:51 · 第 17 小节 | 1:55 · 第 37 小节 |
| [鲸背上的灯塔](public/scores/whale.pdf) | 幻想动漫 | 0:33 · 第 21 小节 | 1:20 · 第 49 小节 |
| [等到灯都亮了](public/scores/windows.pdf) | 浪漫抒情 | 0:53 · 第 17 小节 | 2:00 · 第 37 小节 |

表中时间为 1× 速度下网页钢琴的时间。动漫风格三曲为独立创作，与「动漫关联」分组中的历史作品分开。可搜索「华语流行」「动漫音乐」「浪漫抒情」或专辑名称。第二辑初版的编曲与排谱代码在 [scripts/originals/sunshowers](scripts/originals/sunshowers)，重建方式与下文第一辑相同，运行前进入对应目录。

## 沿途有光

打开「曲谱库 → 原创 12」，搜索「沿途有光」，点绿色播放键即可演奏。选好曲目后用「听副歌」和「听第二遍」对比两次旋律，点「原谱」跟随演奏翻页。三首均为钢琴独奏，主歌和副歌由右手唱出。

| 曲目 | 拍号 | 第一遍副歌 | 第二遍副歌 |
| --- | --- | --- | --- |
| [把晚霞寄给你](public/scores/letters.pdf) | 4/4 | 第 17 小节 | 第 37 小节 |
| [汽水列车](public/scores/soda.pdf) | 4/4 | 第 17 小节 | 第 49 小节 |
| [月亮入海时](public/scores/tidal.pdf) | 6/8 | 第 17 小节 | 第 37 小节 |

第一辑初版源文件位于 [scripts/originals](scripts/originals/)，[段落表](src/library/originals.json)记录了起始小节与时间。MIDI 记录分手、力度、踏板和微小速度变化，MusicXML 适合再编辑。网页日常运行使用已导出的 MIDI 与 PDF。若要重新排谱，请安装 mido 1.3.3、Verovio 6.5.0 和项目的 Playwright / Chromium，在 scripts/originals 下依次执行 `python3 score.py`、`python3 pages.py`、`python3 export.py`、`node print.mjs`。产物留在该目录，未自动覆盖曲库原件。PDF 中文字形随系统字体而异。

## 立即演奏

打开独立版 HTML，点「曲谱库 → 上期 36」。点曲名右侧的绿色播放按钮就能听，点曲名可以先选曲。推荐从《紫竹调》《奇异恩典》《匈牙利狂想曲第二号 · 弗里斯卡》开始。选好曲目后可点「原谱」对照历史底本，点「练习谱」查看实际演奏的音符。

「华语传唱」有 30 首，「流行旋律」有 59 首，「网络配乐」有 24 首，「动漫关联」有 16 首。分组有交集。「网络配乐」按旋律和使用场景选曲，未按榜单热度排序。可以搜「柯南」「猫和老鼠」「EVA」「凉宫」「幻想曲」或「网红曲」，点绿色播放键即可听到对应的历史曲调。

1.4 版的 [36 首新曲](新增曲目.csv) 均有 MIDI 与历史谱页，可分手弹奏。「原谱」可查看当时的记谱和出处，「练习谱」跟随本版钢琴编配。工尺谱的节拍与装饰音有多种解释，本版根据板眼和乐句整理。长篇作品有主题选段，具体范围在表中标明。另附 [逐首实播数据](逐首实播.csv)。新旧文件地址不同时，建议先在旧版「本地」导出 .xjp 备份，在新版「导入或恢复」中选取该文件。

动漫分组也收录与《四月是你的谎言》《钢琴之森》或相关曲集有关的古典作品及主题。曲目旁会标记关联作品，部分仅有主题关联。这里使用历史版乐谱，没有附带动画原声、流行歌曲录音或现代改编谱。参考[音乐资料](https://www.kimiuso.jp/music/)、[关联曲集](https://www.kimiuso.jp/sp/music/soundtrack3.html)和[钢琴之森曲目](https://columbia.jp/pianonomori/pianoselection.html)。

## 从《月光奏鸣曲》开始

打开「曲谱库 → 贝多芬奏鸣曲」，选择「第 14 号」，点第一乐章。开启「乐章连播」，按播放键即可从当前乐章听到最后。点「原谱」阅读扫描件，三个乐章均可按演奏位置自动翻页。手动翻页会暂停跟随，点「跟谱翻页」即可恢复。其他作品可在练习谱中跟随进度，原版 PDF 需手动翻页。

贝多芬的 32 首钢琴奏鸣曲共 102 个乐章，按作品顺序排列。莫扎特 K.331 的三个乐章也能连播，第一乐章含主题及六个变奏，第三乐章为《土耳其进行曲》。克莱门蒂 Op.36 第 1 首的三个乐章合为一个条目。演奏小节按反复展开后的先后顺序计数，76 个 Durand 版乐章会在原谱播放器中另标出印刷小节位置。

## 第一次使用

1. 打开交付的独立 HTML，选择金色播放键。首次发声需要一次点击或按键。桌面端推荐使用近期版本的 Chrome。用浏览器打开，访达的快速查看可能不会执行网页脚本。
2. 点「曲谱库」，试搜「致爱丽丝」「贝多芬 月光」或「德彪西 月光」。可按作曲家、风格、难度筛选，也可打开「经典名曲」。选中多项结果中的一首后，标题栏箭头可在这些结果间切换。若只匹配一项，切换范围为全部内置曲目。选曲后按播放，点「原谱」可一边听一边翻页、缩放，或下载内置 PDF。点「练习谱」返回跟谱模式，点「瀑布流」看音符落下。
3. 练习时可切换为「左手」伴奏，调至 0.75×，点「A–B」输入 8 和 12 后选择「循环演奏」。关闭分段后可再次从整曲任意位置起播。重复段按演奏顺序编号。
4. 按 A S D F G H J K 弹白键，按 W E T Y U 弹对应黑键。按住 Shift 或点「延音」保持踏板。琴键可多指触控与滑奏，触点越靠近键底力度越大。拖动缩略键盘定位音域，点击两侧箭头移动八度。宽屏可展开全部 88 键。打开「音名」可对照琴键读音高，手弹时琴盖上显示音名与力度。播放时也能跟弹。
5. 点「Yamaha C5」打开音色设置，用「试听 C4」比较音乐厅、夜曲和录音室，随后调整混响与力度。五层和十六层下还能调节机械声与共鸣。原始力度完全相同的内置版本默认有轻微的声部和节拍强弱处理，可关闭。其他版本保留原有力度。外接 MIDI 需用户主动申请权限和选择端口，外接输出将关闭网页重复发声。
6. 默认仅本次会话保留收藏。勾选「在本机记住设置和收藏」后写入本机浏览器偏好。导入的曲谱单独自动保存，不受收藏开关影响。切出页面时自动暂停。外部目录只有点击链接才会跳转到第三方网站。

## 练习谱里的连音线

点「练习谱」，选《月光奏鸣曲》第一乐章，慢放演奏第 35–37 小节。左手两个低音各有一条连音线。弧线两端的同音只按一次，沿线保持到最后一个符头的时值结束。换行时，行尾的弧线在下一行的左侧接续。点延续符头可以从对应位置听剩余时长。

- 弧线和续音符头替代「上小节延音」文字，能看清和弦中哪些音需要继续按、各自持续多久。小节线后仍按住超过 35 毫秒才跨线连接，单靠踏板延长的声音不连。小节内的切分长音也会拆开连写。
- 单声部的休止居中，能分出两条声部时休止符分别上移、下移。6/8 按两个附点四分拍分组。极短的演奏音缩成带斜杠的小音符。弱起按实际长度显示，《致爱丽丝》开头两音单列为第 1 小节。
- 练习谱从按键事件推算时值与声部，可能把连奏重叠看作延音。需要确认原作的分句、装饰音、连线或指法时，请切换「原谱」。

## 和声透镜

在曲名右侧点「和声」，小节标尺下会出现和弦名、低音、旋律最高音、构成音、置信度和一句讲解。瀑布流与练习谱都能看。暂停后可拖进度条，或在练习谱点「上一小节」「下一小节」逐格对照。再点「和声」收起，不会暂停演奏。默认关闭，仅保留本次页面的开关状态。

- **跟着拍子听和弦变化**。打开《月光奏鸣曲》第一乐章第 3 小节，2/2 的两个二分拍依次显示 A → D/F#。当前段下方有高亮线。点任一和弦可定位到这段的起拍，暂停时仍保持暂停。多段小节最多显示四段，单段小节仍显示一个大和弦名。
- **区分实奏和推测**。《D 大调卡农》开头的低音按拍反复，透镜参考后面加入的声部，给出 D → A → Bm → F#m。标有「推测」时请留意低置信度，「实奏音级」只列当前段实际按下或延续的音级。
- **先看转位**。在「曲谱库」选《第六滴雨》，跳到「开窗」，也可用 A–B 循环第 55–62 小节。试唱低音 D、C#、B、A、G、F#、E、A。第 60 小节 D/F# 表示根音是 D，最低音是 F#，它把 G 和 E 连成下行的三步。
- **再听功能**。打开巴赫《C 大调前奏曲》听第 1–4 小节的 C → Dm7/C → G7/B → C，观察主、下属、属、主如何往返。斜线后是低音，罗马数字标根音级数，和弦名里的 7、9 等说明具体构成。
- **怎么看不确定的地方**。按演奏顺序编号，弱起也占一格。依据拍号、低音变化与按键时长判断是否分段。跨小节长音计入，踏板余响不计。切换左右手仍可对照双手和声，手弹与外接 MIDI 输入不参与分析。旋律最高音取当前段的音高峰值。和弦外音可能是经过音、装饰音，也可能来自另一个和弦。
- 置信度表示音符与模板的吻合程度。音符太少或混杂时显示「待辨」，没有按键音时显示「休止」。调性不明时省略级数和功能。标有「推测」的级数也需听辨。转调、复杂复调和一小节多次换和弦时，建议分手慢放核对。

下一阶段的讲解、跟弹、听辨和创作计划见[优化方案第 08 节](docs/optimization-plan.html#roadmap)。

## 声音与触键

- 加载时视口宽度大于 768 像素默认用 16 层，窄屏默认 5 层。已保存的偏好优先。还可切换到 1 层或 3 层以减少解码开销。每个采样音的不同力度对应不同实录，音域以小三度为间距取样，正常情况下转调不超过一个半音。触屏和鼠标按触点纵向位置推算力度，外接 MIDI 可直接传入力度值。
- 3 种预设均使用同一架钢琴，通过高低频均衡及立体声反射调节空间和明暗。低音松键时尾音较长，高音区模拟无制音器的自然衰减。按住 Shift 或使用延音开关会保持手弹余音，重新敲击同音时衰减旧音。手弹 MIDI 输入的 CC64 低于 64 时还能改变制音时间。
- 桌面目标解码缓存为 224 MiB，窄屏为 88 MiB。复音预算分别为 96 和 48，包含机械声。活动音可能短暂占用额外内存。平常只预取即将使用的采样，缺少目标层时先选取已就绪的近邻采样并异步加载准确层。同一音区尚无完整采样时，可用预热的 30 个短采样之一补上起音，最长约 2.6 秒。弱网或密集乐段可能产生短暂音色变化。超长按音受原始采样长度限制。
- 浅金色表示手弹，琥珀色与绿色分别表示自动演奏的左手和右手。点击谱表箭头移动一小节，标题区箭头用来切换曲目。缩略键盘支持拖动、方向键、Page Up 和 Page Down。

主音及备用起音解码后分别按双声道功率校准。高音区的测量窗口随琴弦衰减速度缩短，避免尾部的安静段过度放大起音。C5 采样的左声道延后约 0.29 毫秒，以减少单声道合并时的抵消。左右声道明显偏向一侧的采样会适度收窄音量差。六个音区共用各自的高通滤波器，机械声单独滤波，保留低音琴弦的基频。原始采样文件不变。

按音区和力度层测量 480 个主采样的音高偏移和声道峰值。校音以 A4 = 440 Hz 为中心，保留从 A0 约 −21 音分到 C8 约 +31 音分的平滑伸展。内置音频每 25 毫秒检查一次播放队列，提前排入约 320 毫秒的起音。浏览器只要能及时恢复，短时间的界面繁忙就不会改变已经排好的音符。外接 MIDI 的预排时间为 140 毫秒。

## 曲谱与导入

内置 400 个可演奏条目，按作品、乐章或练习曲计数，合计约 20 小时 8 分。共 12 首原创，其中两辑 11 首、钢琴手记 1 首。1.4 版相比 1.3 新增 36 份钢琴编配。按主分类统计，华语古调或传唱曲 14 首、流行及传统歌曲 11 首、动画关联曲 7 首、短视频配乐选曲 4 首。部分曲目取早期旋律或选段。历史版的旋律、和声、段落可能与常听版本不同。查看 [新增曲目](新增曲目.csv)、[完整目录](曲目清单.csv)、[逐项核对范围及修订](谱面核对.csv) 与 [版本台账](src/library/editions.json)。另有 50 条外部古典索引，部分与内置曲目重合。

「找谱」提供华语经典、流行钢琴、网络热门、动漫音乐各 100 条[曲名索引](找谱索引.csv)。22 条通向具体曲集，其余通向出版目录或书店检索。书目可能更新或绝版，外部入口不保证能获得谱本。索引不含音符或音频，单独计数。

### 经典名曲 · Mutopia 新增 12 首

打开「曲谱库 → 经典名曲」，搜索中文名、原文标题或作品号。试搜「肖邦 夜曲」「门德尔松 Op.19」「四季 一月」或「格诺西恩」。选曲后点「原谱」看 A4 版，点「帮助与来源」看该版的转录者、来源和许可。全库现有 400 个版本、42,482 个演奏小节、590,893 次起音。

| 作曲家 | 本批新增谱本与 Mutopia 来源 | 数字谱许可 |
| --- | --- | --- |
| 肖邦 | [降E大调夜曲 · Op. 9, No. 2](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1590) | CC BY-SA 3.0 |
| 肖邦 | [雨滴前奏曲 · Op. 28, No. 15](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=471) | Public Domain |
| 肖邦 | [升F小调玛祖卡 · Op. 6, No. 1](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1687) | CC BY 3.0 |
| 肖邦 | [G小调第一叙事曲 · Op. 23](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1959) | CC BY-SA 4.0 |
| 李斯特 | [降D大调安慰曲 · S.172 No. 3](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1647) | CC BY 3.0 |
| 德彪西 | [第二阿拉伯风格曲 · L.66 No. 2](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1994) | CC BY-SA 4.0 |
| 萨蒂 | [吉姆诺佩蒂第二号 · Gymnopédie No. 2](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=38) | Public Domain |
| 萨蒂 | [吉姆诺佩蒂第三号 · Gymnopédie No. 3](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=39) | Public Domain |
| 萨蒂 | [格诺西恩第一号 · Gnossienne No. 1](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2035) | CC BY-SA 4.0 |
| 门德尔松 | [无词歌 · 威尼斯船歌 · Op. 19, No. 6](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1679) | CC BY 3.0 |
| 柴可夫斯基 | [四季 · 一月炉边 · Op. 37a, No. 1](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1171) | Public Domain |
| 阿尔贝尼斯 | [海滨的呢喃 · Op. 71, No. 6](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=898) | Public Domain |

本批提供 16 组原件，其中《古老的法国歌曲》（2080）、《在山魔王的宫殿里》（1888）、《陌生的国度和人们》（354）、《音乐瞬间 · 第 3 首》（1023）与已有 MIDI 和 PDF 逐字节相同，沿用原条目。也可用「古法兰西歌曲」「童年情景·异国与异国人」「F小调音乐瞬间」查找。

演奏保留所附 MIDI 的速度、反复和装饰音。肖邦 Op. 6 第 1 首为升 F 小调，数字演奏的速度比印刷谱标示慢。《格诺西恩第一号》的原谱没有常规小节线，播放器按 MIDI 的 4/4 拍分段，演奏小节数仅供定位。手别按谱表音轨划分，跨手处请对照原谱。

### 保存自己的曲谱

1. 用顶部「导入乐谱」选择文件，或将多份文件拖到网页。单份演奏谱可选音轨，批量导入后会打开「本地」列表。导入完成后再关闭窗口。
2. 使用同一浏览器的同一用户配置重新打开原地址或原 HTML，进入「曲谱库 → 本地 → 可演奏」。点绿色播放按钮可直接演奏并沿用上次的音轨选择，点曲名可重新选择音轨。下载图标保存原文件，移除操作需再次确认。
3. 若想把自己的谱与某首歌对应起来，在「找谱」按曲名、艺人或动画名称搜索，点「导入谱」并选择文件。批量导入时，也会按文件名、曲名或用连字符分隔的名称匹配。关联根据名称确定，程序不会识别旋律，请核对匹配结果。「找谱」优先显示已关联的可演奏曲目，有可用谱时可点「可直接播放」筛选。多份同名谱可在「本地」分别打开。
4. 在「曲谱库 → 本地」点「导出备份」，将 .xjp 文件保存在其他位置。换设备、换浏览器、移动 HTML 或清理站点数据前请先备份。用「导入或恢复」选择备份即可合并到本机曲库。备份含原始文件、曲名关联和音轨选择，不含内置曲库、偏好或收藏。备份未加密，请妥善保管。

本地谱保存在浏览器 IndexedDB 中，启动时只读目录，使用时才取回原文件进行解析。文件不会上传或自动同步至其他设备。无痕浏览、系统清理、浏览器存储权限或空间不足都可能影响留存。出现「仅本次」时，在关闭网页前导出备份。旧版只在页面内存里打开的文件需要重新导入一次。站点版的离线缓存和个人曲库分开管理。

| 类型 | 可用功能 | 适用范围 |
| --- | --- | --- |
| 内置版本 | 自动演奏、练习谱、瀑布流、分手、原谱阅读与下载 | 有独立的音符数据与 PDF。手别按谱表或声部分配，跨手处参照原谱 |
| MIDI | 播放、选择音轨、瀑布流、简化练习谱 | 0、1 型 PPQ，2 MiB 内，至多 128 轨。支持速度、拍号、调号、CC64，过滤鼓通道和 88 键之外的音符。未标记手别时按轨选取 |
| MusicXML、MXL | 常用钢琴记法可播放，含原谱排版视图 | UTF-8 的 score-partwise，5 MiB 内，解压总量 25 MiB 内。支持常见反复、一二房、和弦、跨小节延音线、谱表、力度与踏板。移调、整小节重复与已识别的复杂跳转仅供阅谱。演奏略过装饰小音符，嵌入外部资源的谱可能无法导入 |
| PDF、PNG、JPEG、WebP | 本机阅读与缩放 | 每份 25 MiB 内。图片没有自动识谱，独立导入的 PDF 不会发声。加密 PDF、缺少嵌入字体或特殊编码的文档可能显示不全 |

可演奏文件限制为 30 分钟、50,000 个音符和 5,000 个展开小节，另有限制异常密度、XML 小节数和导入耗时的保护。练习谱根据演奏事件重排，长音、声部、反复、装饰、休止和节奏拼写可能与底本有差异。钢琴的音色来自采样，速度和力度并不代表某位演奏者的诠释。

## 构建与运行

[GitHub Pages](https://weepwood.github.io/Piano-Studio/) 随主分支更新。部署前会核对曲库和采样、运行测试并构建网站，仅发布 `dist/`。个人导入的曲谱保存在当前浏览器。切换到网页版时，可从原页面的「曲谱库 → 本地」导出 .xjp 备份，再在新版中「导入或恢复」。

使用 Node.js 22.13 以上，建议 Node.js 24 或 26，依赖版本见 package-lock.json。源码包包含所需曲谱和采样，无需重新采集素材。首次安装开发依赖需要网络。

```sh
npm ci
npm run dev
```

运行开发服务器后，打开终端给出的本机地址。生产打包和本地预览如下。

```sh
npm run build
npm run preview
```

- `dist/` 是可直接放到静态服务器的站点。保留根目录的 index.html、sw.js、NOTICE.txt、assets、vendor、keys、attacks、scores 及文件名。子路径部署请使用以斜杠结尾的站点地址。服务器应为 .mjs 和 .js 返回 JavaScript 类型，为 .wasm 返回 application/wasm。服务端不需要数据库、密钥、音频生成服务或文件上传接口。
- `release/弦间钢琴.html` 是可单独移动的离线文件，约 231 MiB，包含曲谱、音源和排版器。直接双击请使用这份独立版。线上站点按需加载资源，适合手机和网络分发。
- 网站版通过 HTTPS 或 localhost 使用「演奏设置 → 离线保存」。提示完成后再断网。离线缓存按发布内容分版本，更新前关闭旧页面并在新版本重新保存，浏览器清除站点数据也会移除离线内容。开发模式隐藏离线保存。
- 新版应先部署完整静态目录，在同一测试路径验证后再整体替换。若需要回滚，恢复上一整个目录，并提示用户关闭旧标签重新访问。不要长期强缓存 index.html 和 sw.js。

## 验证

```sh
npm run catalog
npm test
NODE_ENV=production node --import tsx scripts/audit-practice.mjs
npm run build
npx playwright install chromium webkit
npm run test:browser
npm run test:stage
npm run test:playback
npm run test:voices
npm run test:tone
npm run test:levels
npm run test:chain
npm run test:local
npm run test:repertoire
npm run test:originals
node tests/chorus.mjs
node tests/album.mjs
npm run test:songbook
npm run test:transfer
npm run test:stress
npm run test:moonlight
```

`test:tone` 在 Chromium 和 WebKit 里通过原始文件的 SHA-256 识别实际启动的声音节点，检查机械声切换、延音、重载和旧偏好。它使用隔离的测试浏览器。`test:levels` 在 Chromium 中离线渲染 88 键的 16 个力度层，验证音量逐档上升、无静音或越界峰值，并检查 C5 附近的双声道电平和单声道相消。

[`scripts/audit-practice.mjs`](scripts/audit-practice.mjs) 在本地逐行渲染全库练习谱 SVG，检查起音数、连线配对、游标顺序与和声段的连续性。统计和抽查位置以 JSON 输出，异常时退出码非零。见[复核结果、分拍参数与局限](docs/accuracy-audit.html#sec11)。

`catalog` 校验曲目、版本元数据、PDF 标头、音频和谱本摘要，并生成统计。浏览器测试临时在 127.0.0.1 上启用静态服务器。巴赫实播约一分钟，《月光》三乐章并行实播约三分半钟。压力测试故意阻塞主线程。建议在本机依次运行，繁忙或内存不足可能影响测量。详见 [验收记录](验收记录.md)。

## 代码导航

| 文件 | 作用 |
| --- | --- |
| [src/library/local.ts](src/library/local.ts) | 本地目录、曲谱原件、曲名关联与备份恢复 |
| [src/main.tsx](src/main.tsx) | 播放界面、视图切换、会话与文件状态 |
| [src/audio/acoustics.ts](src/audio/acoustics.ts) | 各音区制音、动态增益、频响预设、立体声反射与混响尾部 |
| [src/audio/piano.ts](src/audio/piano.ts) | 采样预取、按力度选层、包络、踏板、复音、混响、解码缓存 |
| [src/audio/transport.ts](src/audio/transport.ts) | 基于 AudioContext 时钟的预调度、变速、跳转、循环和取消 |
| [src/audio/midi-ports.ts](src/audio/midi-ports.ts) | Web MIDI 输入、输出和清音 |
| [记谱时值与声部](src/music/practice.ts)、[拍组与定位](src/music/rhythm.ts)、[练习谱布局](src/ui/scoreLayout.ts) | 连音线、延续音符头、休止与装饰小音符 |
| [src/music/harmony.ts](src/music/harmony.ts) 与 [和声透镜面板](src/ui/HarmonyLens.tsx) | 分拍和弦进行、转位匹配、局部调性估计和听辨提示 |
| [src/music/](src/music/) | MIDI 与 MusicXML 解析、解压边界、速度积分、音高拼写和动态处理 |
| [src/ui/keys.ts](src/ui/keys.ts) | 黑白键与落点的共享坐标、整曲音域 |
| [src/ui/Waterfall.tsx](src/ui/Waterfall.tsx) | 分层画布、刷新和定位 |
| [src/ui/cascade.ts](src/ui/cascade.ts) | 读取音频时钟、绘制音条、键光和粒子 |
| [src/ui/Choice.tsx](src/ui/Choice.tsx) | 共用的 Base UI 选择菜单 |
| [src/ui/](src/ui/) | 响应式键盘、练习谱、瀑布流、阅读器、曲库和控制弹窗 |
| [src/library/](src/library/) | 版本、来源、谱本摘要、外部检索目录与统计 |
| [scripts/](scripts/) | 生成第三方声明、校验曲库、离线缓存与独立版打包 |
| [tests/](tests/) | 单元、全库时钟模拟、浏览器操作及全曲音频测试 |

## 音源、谱本和第三方声明

- 音源为 Alexander Holm 的 [Salamander Grand Piano V3](https://archive.org/details/SalamanderGrandPianoV3)，采用 [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)，来自 [Jan Forst 的采样封装](https://github.com/darosh/samples-piano)。选取 30 个根音、每个 16 层，加 88 个离键、23 个共鸣和 4 个踏板采样，共 595 个。音频经过裁剪、尾部淡出和 MP3 转码，保留立体声。另从第 8 层制作 30 份起音备用短采样。原文件名、起音点、电平和摘要见 [samples.json](src/audio/samples.json)，短采样摘要见 [attacks.json](scripts/attacks.json)。
- 1.4 版使用 [1920 年《曲调工尺大观》](https://imslp.org/wiki/Overview_of_Gongche_Notation_Music_and_Scores_%28Anonymous%29#IMSLP893785)、[1923 年歌集](https://archive.org/details/goldenbookoffavo00beat_0)、[萨蒂的巴黎印本](https://imslp.org/wiki/3_Gymnop%C3%A9dies_%28Satie%2C_Erik%29#IMSLP965445)等历史版本。部分日期为馆藏估年，扫描序号从 1 开始，可能与书面页码不同。使用 Python 3.13 和 mido 1.3.3 运行 `python3 scripts/transcriptions/songbook/render.py`，可从本地录入稿重建 36 份 MIDI 并与打包内容逐字节比较。
- 动画与曲集关联可核对[《战栗的乐谱》资料](https://www.tms-e.co.jp/archives/pdf/release/2008/080418konan.pdf)、[《猫的协奏曲》所用作品](https://digital.lib.washington.edu/bitstreams/e85beede-d59b-4441-854a-5d68e6df190e/download#page=8)、[《凉宫春日的消失》专辑](https://www.haruhi.tv/fanclub/syoshitsu_goods.html)、[《新世纪福音战士》曲目](https://www.evastore.jp/shop/g/gB4004701/)、[相关音乐会](https://www.kingrecords.co.jp/cs/g/gKICA-390/)和[《幻想曲》曲目](https://www.universal-music.co.jp/p/uwcd-8038/)。这些链接仅用于核实曲调关联，所演奏的音符依据表内历史版本。
- 1.3 版的 30 首编配也保留原有谱页。《送别》采用 [1868 年奥德韦原歌](https://levysheetmusic.mse.jhu.edu/collection/100/068)的歌唱旋律，略去钢琴前奏和尾奏。《茉莉花》及八首中国小调据 [1804 年 Barrow 版](https://www.gutenberg.org/files/28729/28729-h/28729-h.htm#Page_316)。另三首中国民歌据 [1884 年 van Aalst 版](https://commons.wikimedia.org/wiki/File:Chinese_music_(IA_cu31924067290001).pdf)。十六首传唱曲调据 [1923 年歌集](https://openlibrary.org/books/OL14790649M/The_Golden_book_of_favorite_songs)。《卡农》据[柏林馆藏十九世纪抄本](https://imslp.org/wiki/Canon_and_Gigue_in_D_major,_P.37_(Pachelbel,_Johann)#IMSLP346264)开头缩编。使用 Python 3.13 和 mido 1.3.3 时，可在项目根目录执行 `python3 scripts/transcriptions/airs/render.py`，重新生成 30 份 MIDI 并逐字节比较。网页构建不依赖 Python。
- 巴赫 BWV 846 前奏曲按 [Kroll 1866 年版 #02206](https://imslp.org/wiki/Prelude_and_Fugue_in_C_major,_BWV_846_(Bach,_Johann_Sebastian)#IMSLP02206) 第 3–4 页录入。莫扎特《土耳其进行曲》按 [1878 年版 #56321](https://imslp.org/wiki/Piano_Sonata_No.11_in_A_major,_K.331/300i_(Mozart,_Wolfgang_Amadeus)#IMSLP56321) 印刷页 126–129 录入。本版修订了若干和声、临时记号与节奏。
- 《月光》三个乐章与另外 73 个贝多芬乐章取自 Paul Dukas 编订的 Durand 1915 年版，谱版号 D.&F. 9327/9328。使用 [Craig Stuart Sapp 整理的扫描页与 Humdrum 转录](https://github.com/craigsapp/beethoven-piano-sonatas)，按谱表提取音高和节奏，另做反复、力度、速度、踏板与装饰音处理。第 30 号前两乐章从合刊截取，交界页保留在两个文件中。转录复验见 [说明](scripts/transcriptions/durand/README.md)。旧版 moon.py 仅供比较，输出为独立的历史文件。日常构建直接使用包内 MIDI，无需 Python。
- 来自 [Mutopia](https://www.mutopiaproject.org/legal.html) 的 244 个条目中，237 个标记为 Public Domain，另有 3 个采用 [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)、1 个采用 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)、3 个采用 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)。作品与数字转录的权利分开记录。本批新增 MIDI 和 PDF 均保持原样，版本年份取自 Mutopia 转录标识。逐项署名和链接见[曲目清单](曲目清单.csv)与发布包 NOTICE.txt。再分发请保留署名、出处、许可及修改说明，改编采用相同方式共享条款的材料时遵守对应许可。
- 构建时从本地依赖生成 [NOTICE.txt](https://weepwood.github.io/Piano-Studio/NOTICE.txt)，网页内点「帮助与来源 → 第三方许可」也可查看。分发时保留声明、授权文本和出处。
