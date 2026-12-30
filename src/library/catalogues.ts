// Links open publisher catalogues only. No sheet music or media is fetched on page load.
const publications: Record<string, string> = {
  不能说的秘密: 'https://www.books.com.tw/products/0010380805',
  '红莲华 紅蓮華': 'https://www.ymm.co.jp/p/detail.php?code=GTP01100453',
  灶门炭治郎之歌: 'https://www.ymm.co.jp/p/detail.php?code=GTP01100453',
  '伴随着你 君をのせて': 'https://www.ymm.co.jp/p/detail.php?code=GTP01100211',
  从天而降的少女: 'https://www.ymm.co.jp/p/detail.php?code=GTP01100211',
  鸽子与少年: 'https://www.ymm.co.jp/p/detail.php?code=GTP01100211',
  '那个夏天 あの夏へ': 'https://www.ymm.co.jp/p/detail.php?code=GTP255370',
  '永远同在 いつも何度でも': 'https://www.ymm.co.jp/p/detail.php?code=GTP255370',
}
for (const t of ['All of Me', 'Perfect', 'Someone Like You', 'Yesterday', 'Your Song'])
  publications[t] = 'https://www.halleonard.com/product/1193166/peaceful-pop-piano-solos'
for (const t of ['Hello', 'I’m Not the Only One', 'Let Her Go', 'A Thousand Miles'])
  publications[t] = 'https://www.halleonard.com/product/156329/pop-piano-solos-2nd-edition'
for (const t of ['Blinding Lights', 'Dance Monkey', 'All Too Well', 'Heat Waves', 'Easy on Me'])
  publications[t] = 'https://www.halleonard.com/product/1118535/simple-pop-songs'
export function catalogue(kind: string, title: string, credit: string) {
  const q = encodeURIComponent(title + ' ' + credit + ' 钢琴谱')
  if (publications[title]) return { url: publications[title], label: '曲集' }
  const url =
    kind === '动漫音乐'
      ? 'https://www.ymm.co.jp/'
      : /^[a-z]/i.test(credit)
        ? 'https://www.halleonard.com/search/search.action?keywords=' + encodeURIComponent(title)
        : 'https://search.books.com.tw/search/query/key/' + q + '/cat/all'
  return { url, label: kind === '动漫音乐' ? '出版目录' : '搜曲集' }
}
