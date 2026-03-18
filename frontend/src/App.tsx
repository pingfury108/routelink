import { Routes, Route } from 'react-router-dom'
import { Layout } from './components/Layout'
import { Home } from './pages/Home'

// TODO: 添加更多页面路由
// import { XXX } from './pages/XXX'

function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        {/* TODO: 添加更多路由 */}
        {/* <Route path="/xxx" element={<XXX />} /> */}
      </Routes>
    </Layout>
  )
}

export default App
