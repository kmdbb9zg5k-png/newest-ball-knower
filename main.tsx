import './solo/soloPresentation.css';
import {StrictMode,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {Analytics} from '@vercel/analytics/react';
import {PublicEntryRouter} from './PublicEntryRouter';
import {AnalyticsPreferences,useAnalyticsChoice} from './AnalyticsPreferences';
import {redactAnalyticsUrl} from './analytics';
import {recordApproximateVisitorLocation} from './visitorLocation';
import {startModeProgressionBridge} from './modeProgressionBridge';
import {installNativeApiBridge} from './nativeRuntime';
import './index.css';
import './fantasyMatchupMobileFix.css';

installNativeApiBridge();

startModeProgressionBridge();

function OptionalAnalytics(){
  const consent=useAnalyticsChoice();
  useEffect(()=>{if(consent==='allow')void recordApproximateVisitorLocation()},[consent]);
  return <><AnalyticsPreferences/>{consent==='allow'&&<Analytics beforeSend={redactAnalyticsUrl}/>}</>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PublicEntryRouter />
    <OptionalAnalytics />
  </StrictMode>,
);
