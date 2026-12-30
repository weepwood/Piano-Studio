import { memo } from 'react'
import { Maximize, Minimize, Sparkles } from 'lucide-react'
import { Choice } from './Choice'
import { scenes, type Scene } from './sky'
const options = Object.entries(scenes).map(([value, { label, swatch }]) => ({ value, label, swatch }))
export const SceneControls = memo(function SceneControls({
  scene,
  change,
  immersive,
  expand,
}: {
  scene: Scene
  change: (s: Scene) => void
  immersive: boolean
  expand: (open: boolean) => void
}) {
  const title = immersive ? '退出沉浸模式' : '沉浸模式'
  return (
    <div className="effects">
      <Choice
        label="瀑布流效果"
        icon={<Sparkles />}
        value={scene}
        dark
        options={options}
        onSelect={(v) => change(v as Scene)}
      />
      <button aria-label={title} title={title} onClick={() => expand(!immersive)}>
        {immersive ? <Minimize /> : <Maximize />}
      </button>
    </div>
  )
})
