import React, { lazy, Suspense, useEffect } from 'react'
import {
  HashRouter as Router,
  Route, Routes
} from 'react-router-dom';

import Footer from './components/Footer';
import Loading from './components/Loading';
import Navbar from './components/Navbar';
import Logo from './components/Logo';
const loadCalculator = () => import('./components/Calculator');
const Calculator = lazy(loadCalculator);
const DataSearch = lazy(() => import('./components/DataSearch'));
const BoxRate = lazy(() => import('./components/BoxRate'));
const BoxSearch = lazy(() => import('./components/BoxSearch'));
const BoxUniversal = lazy(() => import('./components/BoxUniversal'));
const BoxUniversalSearch = lazy(() => import('./components/BoxUniversalSearch'));
const CorrugatedCalculator = lazy(() => import('./components/CorrugatedCalculator'));
const CorrugatedData = lazy(() => import('./components/CorrugatedData'));
const LabelMaker = lazy(() => import('./components/LabelMaker'));
const LabelData = lazy(() => import('./components/LabelData'));
const BoxLayoutDesigner = lazy(() => import('./components/BoxLayoutDesigner'));
const BoxLayoutData = lazy(() => import('./components/BoxLayoutData'));

const loadPage = (Page) => (
  <Suspense fallback={<Loading value="Opening page..." />}>
    <Page />
  </Suspense>
);

function App() {
  useEffect(() => {
    let idleTask;
    let fallbackTimer;
    if (window.requestIdleCallback) {
      idleTask = window.requestIdleCallback(() => loadCalculator().catch(() => {}), { timeout: 3000 });
    } else {
      fallbackTimer = window.setTimeout(() => loadCalculator().catch(() => {}), 1500);
    }
    return () => {
      if (idleTask != null) window.cancelIdleCallback?.(idleTask);
      if (fallbackTimer != null) window.clearTimeout(fallbackTimer);
    };
  }, []);

  return (
    <div className="App text-Roboto h-screen overflow-hidden">

      <Router>
        <Navbar />
        <Routes>
          <Route path='/' element={<Logo />} />
          <Route path='/rate_calculator' element={loadPage(Calculator)} />
          <Route path='/data_search' element={loadPage(DataSearch)} />
          <Route path='/box_rate' element={loadPage(BoxRate)} />
          <Route path='/box_search' element={loadPage(BoxSearch)} />
          <Route path='/box_universal' element={loadPage(BoxUniversal)} />
          <Route path='/box_universal_search' element={loadPage(BoxUniversalSearch)} />
          <Route path='/corrugated_calculator' element={loadPage(CorrugatedCalculator)} />
          <Route path='/corrugated_data' element={loadPage(CorrugatedData)} />
          <Route path='/label_maker' element={loadPage(LabelMaker)} />
          <Route path='/label_data' element={loadPage(LabelData)} />
          <Route path='/box_layout_designer' element={loadPage(BoxLayoutDesigner)} />
          <Route path='/box_layout_data' element={loadPage(BoxLayoutData)} />



          <Route path='/loading' element={<Loading />} />
        </Routes>
        <Footer />
      </Router>
      
    </div>
  );
}

export default App;
