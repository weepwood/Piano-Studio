# 弦间 · 一首曲子的演示课

Piano-Studio v1.9.0　/　第 2 轮　/　个人音乐学习

先听[《第六滴雨》](creative/sixth-raindrop.html)，再看[作品说明](creative/sixth-raindrop.md)。这次演示围绕一个问题展开。同一段旋律换了伴奏、沿音阶移高，为什么还能听出原来的样子？

## 01 目标与验收

用桌面 Chrome 打开在线钢琴，点下第一键，选曲试听。再打开原创页，听完第 5–12 小节后暂停，试着哼出开头四个音。接着从第 21 小节往后听，看能否在第 29 小节认出原句，听听前后衔接是否自然。旋律是否好记、段落是否连贯，由所有者复听判断。页面应能从指定小节复听，播放全程无漏音、无挂音。

## 02 只保留影响演示的发现

| 已证实的依据 | 对本轮的意义 |
| --- | --- |
| src/main.tsx 的 choose / activate 接入 src/library/index.ts，Transport 共享时钟驱动谱面和演奏 | 沿用现有选曲与音色，新增独立学习页，产品代码不变。 |
| src/audio/transport.ts:147,209–213 每 25 ms 调度，网页预排 320 ms，启动预留 45 ms | 45 ms 仅用于自动起奏。手弹接触到出声需单独测量。 |
| src/audio/piano.ts:293–325,523–556 预热 8 个根音，冷键可等待加载 | 先测首次解锁、冷键和热键，再决定是否换预取顺序。 |
| src/library/series.ts:149–158 有 11 首原创与 3 个乐章的跟页规则 | 练习谱按事件重排，新作的详细分析按小节定位，不承诺 PDF 自动翻页。 |
| scripts/sw.template.js:42–52 在重存失败时删除本版缓存 | 在线版可主动保存离线。已有完整缓存的演示机遇到网络中断时值得保护。 |

## 03 保留的基线与证据边界

首轮实测 387 个版本、41,251 个演奏小节、573,677 次起音，清单 387 行 × 19 列一致。公共资源 168.11 MiB，PDF 占 67.30%。完整站点约 173.24 MiB，首次访问按需加载。独立版 230.55 MiB，仅随构建附带。

首轮 24 个 Node 用例通过。沙箱内 npm test 与 npm run build 的 tsx CLI 曾遇 listen EPERM。分步隔离构建两次内容版本一致。首轮模拟确认同版重存第二批失败后旧缓存被删。真实 Chrome 声音、配额与断网刷新仍待验证。

## 04 桌面 Chrome 声音标准

所有者采纳首轮建议。内放或有线热键 P95 ≤ 50 ms 作为试验线，蓝牙单列。建议先听 BWV 846 的开头，再听《第六滴雨》第 21–36 小节（1:00–1:48），覆盖模进和回归。优先检查漏音、挂音，再比较延迟与音色变化。

冷开 5 次，分别记可按键时间与首次手势到有效声波时间。热键 30 次用同一外录时间轴量接触和声音起点，升序第 29 个值取 P95。记录 Chrome 版本、输出设备、录制误差。无测量条件标为缺测。合成试听与项目采样分开记录。

## 05 在线版离线保护

只处理同版本重存失败。先保存 A，断网确认能播放，再模拟重复保存第二批失败。完整版本优先跳过重复下载。确需刷新时先写临时缓存，核对清单并写完成标志，成功再切换，失败只丢弃临时缓存。改动限 scripts/sw.template.js 与 src/ui/Dialogs.tsx 的状态提示。跨版激活后提示重新保存，避免混用 A、B 资源。

## 06 创意主线与接入条件

[打开原创试听与乐理页](creative/sixth-raindrop.html) · [阅读创作手记](creative/sixth-raindrop.md)

这首曲子根据所有者的试听反馈重写。上一版用了太多技巧，主旋律很难记住。原本舒缓的旋律突然换了走向，前后听起来很割裂。新版让同一段八小节问答完整出现三次，中段也沿用它的前两小节。

全曲为 D 大调、6/8 拍，共 40 小节，时长 2 分钟（120 秒）。双手共 321 次起音，右手 138 次、左手 183 次，调外音为 0。八小节主题从第 5、13、29 小节开始，三遍右手的 27 个音保持相同的音高和节奏。左手用分解和弦伴奏，每小节第一、第四格都起音，保持两个大拍的律动。

| 小节 | 段落 | 起点 | 试听要点 |
| --- | --- | --- | --- |
| 1–4 | 引子 | 0:00 | 先听问句。跟着「长、短，长、短」哼 F♯–A–G–F♯，第六格回到开头的音。 |
| 5–12 | 主题 | 0:12 | 第 5、9 小节开头相同。问句停在 A7 上，答句经 C♯ 回到主音 D。 |
| 13–20 | 轻变奏 | 0:36 | 第二遍旋律不变。切到「只听左手」，比较第 5 和第 13 小节，后者在第三格多弹了一个音。 |
| 21–28 | 模进 | 1:00 | 主题前两小节依次从 F♯、G、A 开始，沿音阶逐次上移一级。第 27–28 小节接回问句的结尾。 |
| 29–36 | 回归 | 1:24 | 第三遍唱回原来的音高，左手逐渐稀疏。听第 28 小节末的 G 怎样落到第 29 小节的 F♯。 |
| 37–40 | 尾声 | 1:48 | 只保留答句。最后的 D 延续到第六格，踏板把余音送到曲尾。 |

先选「只听右手」，点「主题」（0:12）后播放。到「轻变奏」（0:36）时暂停，试着哼出开头四个音。再选「双手合听」，从「模进」（1:00）往后听。进入「回归」（1:24）时，留意第 28、29 小节之间的衔接。

创作资料独立保存在 docs/creative，本轮内置总数维持 387。

.github/workflows/pages.yml 仅上传 dist。docs 路径不会因推送 main 就自动出现在 Pages。当前用本地 HTML 试听。以后若需在线分享，先在构建后将该自包含页面单独复制至 dist/creative 并验证 URL。这样它只在线可用，不在已经生成的 SW 离线清单中。

正式入库前需校对双谱表 PDF，在 public/scores 放入同 ID 的 MIDI/PDF，更新 src/library/editions.json 的手别 lr、弱起、版本和摘要，补段落及页码。先处理 scripts/catalog.ts 强制两次副歌与 series.ts 每页 16 小节的假设。禁止为通过检查伪造副歌。再生成 stats、同步 CSV、参照和数量检查，复核新增曲的 40 小节、120 秒与 321 次起音。

## 07 接下来只做五件事

1. 先听原创页，试哼第六格落回的 F♯，比较三遍主题，记录模进接回原句时的听感。
2. 在桌面 Chrome 上测在线钢琴首音、热键和两段参考音乐。
3. 保护在线版已存好的同版本资源，验证断网再开。
4. 固化曲库清单与生成统计对照，确保独立作品没有改变内置数据。
5. 运行第 09 节清单，完成手工试听和范围复核后，由管家直接向 main 交付。

## 08 最小实施路线

| 优先级与规模 | 依据和改动 | 依赖、风险与验收 |
| --- | --- | --- |
| P0 · 创作 S | scripts/creative 与 docs/creative 单曲演示 | 反读 MIDI 的 321 次起音，核对主题完整出现 3 次、调外音为 0。逐段复听，检查第 28–29 小节的衔接和曲尾收音。 |
| P0 · 声音 S | 按第 04 节检测 piano.ts 与 transport.ts | 沿用当前参数，只有同机复现超标才试调。避免扩大预取拖慢首音。 |
| P0 · 数据与交付 S | scripts/catalog.ts、曲目清单.csv 与第 09 节 | 前两项通过后执行。防止统计漂移或误发布未检查文件。任一失败都暂停推送。 |
| P1 · 同版缓存 M | 第 05 节的 SW 与设置状态 | 先在 Chrome 复现。额外缓存占空间。重存失败后仍能断网刷新并播放是验收条件。 |

S 预计 1–2 人日，M 预计 3–5 人日。创作已出本轮样稿。产品改动留到后续，暂不扩展其他阶段。

## 09 直接推送 main 前的完整检查

在项目根目录、依赖已就绪且可写的环境运行。下列命令不会提交或推送。最后一条开启本站预览，人工验证后用 Ctrl+C 停止。

```sh
set -eu
git status --short --branch
git diff --check
git diff --cached --check
./node_modules/.bin/tsc --noEmit
node --import tsx --test tests/*.test.ts
python3 scripts/creative/sixth-raindrop.py --check
npm test
npm run build
git diff --exit-code HEAD -- src/library/stats.json
for p in index.html NOTICE.txt sw.js vendor/pdf.worker.min.mjs keys/v8-60.mp3 scores/846.pdf scores/halfbeat.mid
do
  test -s "dist/$p"
done
python3 - <<'CHECK'
import csv, json
from pathlib import Path
def read(name):
    return json.loads(Path("src/library/"+name+".json").read_text(encoding="utf-8"))
ed=read("editions")
st={x["id"]:x for x in read("stats")}
with open("曲目清单.csv",encoding="utf-8-sig",newline="") as f:
    rows=list(csv.reader(f))[1:]
assert len(rows)==len(ed)==len(st)==len(set(e["id"] for e in ed))==387
for i,(e,row) in enumerate(zip(ed,rows),1):
    k=e["id"]
    x=st[k]
    path="public/scores/"+k
    t=int(x["duration"])
    fields=[i,e["composer"],e["title"],e["opus"],e["style"],["","入门","进阶","挑战"][e["level"]],
            "%d:%02d"%divmod(t,60),x["measures"],x["count"],len(e["hands"]),e["edition"],
            e["transcription"],e["rights"],e["source"],e["name"],path+".pdf",e["pdfHash"],
            "src/music/prelude.ts" if k=="846" else path+".mid",e.get("midHash","")]
    assert row==list(map(str,fields)),(i,k)
print("PASS 387 x 19")
CHECK
git status --short --untracked-files=all
npm run preview -- --port 4173 --strictPort
```

桌面 Chrome 打开预览地址，冷开、手弹、变速、切歌、分手、暂停，再打开原谱与瀑布。保存离线后断网刷新，切回在线，确认无控制台异常。另开作品页，按第 06 节逐段跳转、暂停续播、切换左右手，听完第 40 小节的余音。按第 04 节记录结果。检查 git status 仅有预期文件，提交前复核暂存差异。如合并 main 后内容变化，须在最终待推送版本重跑。只推送已检查的提交，推送后由管家核实 Pages 部署结果。

## 10 所有者已决定

1. 定位是个人简单演示，平时用来了解音乐。
2. 只保证桌面 Chrome，将原话 crown 理解为 Chrome。
3. 采用第 04 节推荐的声音试验标准。
4. 个人使用范围内暂不投入版权专项审查。
5. 在线版优先，独立版作为附带产物。
6. 个人曲库相关需求搁置。
7. 不新增无障碍项目。
8. 允许完整检查后直接推送 main，不采用 PR 流程。本轮只做交付，提交与推送留给管家。

补充决定采用自由创作方向。每首作品都应让听者从具体小节听懂一种音乐技巧。

### 明确不做

按个人演示范围，搁置版权专项审查、个人曲库扩展、无障碍专项、多浏览器与移动端矩阵、独立版专项优化、PR 流程、账号与遥测。个人使用的取舍不构成对所有版本权属的确认。
