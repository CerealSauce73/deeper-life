import { useEffect, useState } from 'react'
import { GameScreen } from './components/GameScreen'
import { MainMenu } from './components/MainMenu'
import { NewLife } from './components/NewLife'
import { autosave, clearAutosave, hasAutosave, loadAutosave, onSaveProblem } from './game/save'
import type { GameState } from './game/types'

type Screen = 'menu' | 'new' | 'game'
type Theme = 'system' | 'light' | 'dark'

function readTheme(): Theme {
  try {
    return (localStorage.getItem('deeperlife.theme') as Theme) || 'system'
  } catch {
    return 'system'
  }
}

export default function App() {
  const [screen, setScreen] = useState<Screen>('menu')
  const [game, setGame] = useState<GameState | null>(null)
  const [theme, setTheme] = useState<Theme>(readTheme)
  const [saveFailed, setSaveFailed] = useState(false)

  useEffect(() => {
    if (game) setSaveFailed(!autosave(game))
  }, [game])
  useEffect(() => onSaveProblem(setSaveFailed), [])

  useEffect(() => {
    if (theme === 'system') document.documentElement.removeAttribute('data-theme')
    else document.documentElement.setAttribute('data-theme', theme)
    try {
      localStorage.setItem('deeperlife.theme', theme)
    } catch {
      // ignore
    }
  }, [theme])

  const cycleTheme = () => setTheme((t) => (t === 'system' ? 'light' : t === 'light' ? 'dark' : 'system'))

  const start = (s: GameState) => {
    setGame(s)
    setScreen('game')
  }

  return (
    <div className="app">
      <button className="theme-toggle" onClick={cycleTheme} title="Change theme">
        Theme: {theme}
      </button>
      {saveFailed && screen === 'game' && <p className="save-warning negative small">Autosave failed: the game couldn't write to disk. Free some disk space, or delete a save slot you don't need (Save).</p>}
      {screen === 'menu' && (
        <MainMenu
          onContinue={() => {
            const s = loadAutosave()
            if (s) start(s)
          }}
          hasAutosave={hasAutosave()}
          onNew={() => setScreen('new')}
          onLoad={start}
        />
      )}
      {screen === 'new' && <NewLife onStart={start} onBack={() => setScreen('menu')} />}
      {screen === 'game' && game && (
        <GameScreen
          game={game}
          setGame={setGame}
          onNewLife={() => {
            clearAutosave()
            setGame(null)
            setScreen('new')
          }}
          onMenu={() => setScreen('menu')}
        />
      )}
    </div>
  )
}
