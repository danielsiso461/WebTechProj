import './domainServices.js';
import React from 'react';
import { createRoot } from 'react-dom/client';
import APIClient from './DataAccess/APIClient.jsx';
import TranslationService from './Localization/TranslationService.jsx';
import App from './App.jsx';
import SessionGate from './DataAccess/SessionGate.jsx';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <APIClient>
      <TranslationService>
        <SessionGate>
          <App />
        </SessionGate>
      </TranslationService>
    </APIClient>
  </React.StrictMode>,
);
