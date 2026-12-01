import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { HomePage } from './pages/HomePage';
import { CustomerAccountPage } from './pages/CustomerAccountPage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/account" element={<CustomerAccountPage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;