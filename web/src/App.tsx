import { Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { NotFound } from './components/Feedback'
import { ToastHost } from './components/Toast'
import { CircuitDetail } from './pages/CircuitDetail'
import { Circuits } from './pages/Circuits'
import { Compare } from './pages/Compare'
import { DriverDetail } from './pages/DriverDetail'
import { Drivers } from './pages/Drivers'
import { Home } from './pages/Home'
import { RaceDetail } from './pages/RaceDetail'
import { Races } from './pages/Races'
import { Results } from './pages/Results'
import { Standings } from './pages/Standings'
import { TeamDetail } from './pages/TeamDetail'
import { Teams } from './pages/Teams'

export default function App() {
  return (
    <>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="races" element={<Races />} />
          <Route path="races/:year/:round" element={<RaceDetail />} />
          <Route path="circuits" element={<Circuits />} />
          <Route path="circuits/:id" element={<CircuitDetail />} />
          <Route path="results" element={<Results />} />
          <Route path="standings" element={<Standings />} />
          <Route path="drivers" element={<Drivers />} />
          <Route path="drivers/:id" element={<DriverDetail />} />
          <Route path="teams" element={<Teams />} />
          <Route path="teams/:id" element={<TeamDetail />} />
          <Route path="compare" element={<Compare />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
      <ToastHost />
    </>
  )
}
