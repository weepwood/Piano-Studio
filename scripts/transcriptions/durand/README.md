# 核对贝多芬奏鸣曲转录

正式构建和演奏无需这些 Python 脚本。它们用于复查内置文件和从历史版数字谱重建 76 个乐章。贝多芬其余 26 个乐章使用 Mutopia 其他历史版，不参与这一步。

## 交叉检查现有 MIDI

在项目根目录使用安装了 mido 1.3.3 的 Python 运行下列命令。它只读入乐谱文件，另外用 TypeScript 端的单元测试核对同一组参考值。

```sh
python3 scripts/transcriptions/durand/check_midi.py
npm test
```

程序对非空轨按第一次起音排序，同行按轨道位置排序。手别取自项目编目。逐音记录以 tick 计的起音、MIDI 音高、左右手，排序后计算 SHA-256。比对表为 tests/midi-reference.json。此过程检验读取差异，不能确认手别编目或源版排印的每个细节。

## 从转录再生 76 份 MIDI

使用 Python 3.13、converter21 4.0.2、mido 1.3.3。输入取自 [Craig Stuart Sapp 的贝多芬钢琴奏鸣曲库](https://github.com/craigsapp/beethoven-piano-sonatas)，仅用依据 Paul Dukas 编订的 Durand 1915 年版 D.&F. 9327/9328 的乐章。逐项链接在 src/library/editions.json 的 reference 字段，输入文件另备。

在项目外新建空目录，把对应的 sonataNN-M.krn 文件置于其中的 raw 子目录。将下列路径换为项目路径后，从这个空目录运行。

```sh
project=/path/to/Piano-Studio
python3 "$project/scripts/transcriptions/durand/extract.py"
python3 "$project/scripts/transcriptions/durand/verify.py"
```

结果写入当前目录的 facts 和 prepared。程序检查来源标记，展开反复，合并连线与同手同音的同步起音，处理倚音、速度与力度，写入原谱小节编号。生成时对照未标为续音的音符集合检查缺失，核对装饰音、反复边界及 tests/score-proof.json，最后逐字节比较内置 MIDI。请勿用禁用断言的 Python 优化模式运行。

- 同手同音同时出现只计一次，和弦逐音计数。装饰音可能在前一个拍位内起奏。
- 第 14 号第三乐章修订结尾、延音与速度。第 30 号第一、三乐章等处的琶音接入持续和弦。第 32 号第二乐章第二遍回到第 64 小节时，前一个结尾没有同音可延续，按重新触键处理。
- 数字转录与其生成的播放事件可精确比较。扫描纸本的指法、分句、颤音、踏板及编辑差异仍需人工判断。须结合项目根目录的《谱面核对.csv》和《验收记录.md》读取结果。
