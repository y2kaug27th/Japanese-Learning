import '@fontsource/klee-one/600.css'
import './styles/tokens.css'
import './styles/base.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createHashRouter, RouterProvider } from 'react-router'
import { App, RouteError } from './App'
import { Home } from './pages/Home'
import { Log } from './pages/Log'
import { Practice } from './pages/Practice'
import { Review } from './pages/Review'
import { Search } from './pages/Search'
import { SettingsPage } from './pages/Settings'
import { TopicPage } from './pages/Topic'
import { Topics } from './pages/Topics'
import { Vocab } from './pages/Vocab'

sessionStorage.removeItem('navigated')
const router = createHashRouter([{
  element: <App />, errorElement: <RouteError />,
  children: [
    { path: '/', element: <Home /> }, { path: '/topics/:area?', element: <Topics /> }, { path: '/t/:id', element: <TopicPage /> },
    { path: '/vocab', element: <Vocab /> }, { path: '/review', element: <Review /> }, { path: '/practice', element: <Practice /> },
    { path: '/log', element: <Log /> }, { path: '/settings', element: <SettingsPage /> }, { path: '/search/:q', element: <Search /> },
    { path: '*', element: <RouteError /> },
  ],
}])
createRoot(document.getElementById('root')!).render(<StrictMode><RouterProvider router={router} /></StrictMode>)
