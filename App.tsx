import React, { useState, useEffect } from 'react';
import { AppState, MedicalReport, SUPPORTED_LANGUAGES, PatientProfile } from './types';
import { analyzeMedicalAudio, translateExistingReport } from './services/gemini';
import Recorder from './components/Recorder';
import ReportView from './components/ReportView';
import ChatInterface from './components/ChatInterface';
import ProfileSettings from './components/ProfileSettings';
import { Stethoscope, Globe2, AlertCircle, History, ChevronRight, User } from 'lucide-react';

const STORAGE_KEY = 'doc_translator_history';
const PROFILE_KEY = 'doc_translator_profile';
const LAST_SESSION_KEY = 'doc_translator_last_session';

const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [report, setReport] = useState<MedicalReport | null>(null);
  const [selectedLanguage, setSelectedLanguage] = useState<string>('English');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [history, setHistory] = useState<MedicalReport[]>([]);
  const [showChat, setShowChat] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  
  // Profile State
  const [profile, setProfile] = useState<PatientProfile | null>(null);
  const [showProfile, setShowProfile] = useState(false);

  // Load data on mount
  useEffect(() => {
    // 1. Load Profile
    const savedProfile = localStorage.getItem(PROFILE_KEY);
    if (savedProfile) {
        try {
            setProfile(JSON.parse(savedProfile));
        } catch(e) { console.error(e) }
    }

    // 2. Load History
    const saved = localStorage.getItem(STORAGE_KEY);
    let loadedHistory: MedicalReport[] = [];
    if (saved) {
      try {
        loadedHistory = JSON.parse(saved);
        setHistory(loadedHistory);
      } catch (e) {
        console.error("Failed to load history", e);
      }
    }

    // 3. Restore Session (View)
    const savedSession = localStorage.getItem(LAST_SESSION_KEY);
    if (savedSession) {
        try {
            const session = JSON.parse(savedSession);
            // Only restore stable states
            if (session.appState === AppState.RESULTS && session.reportId) {
                const foundReport = loadedHistory.find(h => h.id === session.reportId);
                if (foundReport) {
                    setReport(foundReport);
                    setAppState(AppState.RESULTS);
                }
            } else if (session.appState === AppState.HISTORY) {
                setAppState(AppState.HISTORY);
            }
        } catch (e) {
            console.error("Failed to restore session", e);
        }
    }
  }, []);

  // Save Session State whenever it changes
  useEffect(() => {
    // We only want to save stable states to avoid stuck loading screens on refresh
    if (appState === AppState.RESULTS && report) {
        localStorage.setItem(LAST_SESSION_KEY, JSON.stringify({
            appState: AppState.RESULTS,
            reportId: report.id
        }));
    } else if (appState === AppState.HISTORY) {
        localStorage.setItem(LAST_SESSION_KEY, JSON.stringify({
            appState: AppState.HISTORY
        }));
    } else if (appState === AppState.IDLE) {
        localStorage.removeItem(LAST_SESSION_KEY);
    }
  }, [appState, report]);

  const saveToHistory = (newReport: MedicalReport) => {
    const existingIdx = history.findIndex(h => h.id === newReport.id);
    let updated;
    if (existingIdx >= 0) {
        updated = [...history];
        updated[existingIdx] = newReport;
    } else {
        updated = [newReport, ...history];
    }
    updated = updated.slice(0, 50);
    setHistory(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  };

  const handleSaveProfile = (newProfile: PatientProfile) => {
      setProfile(newProfile);
      localStorage.setItem(PROFILE_KEY, JSON.stringify(newProfile));
  };

  const handleRecordingComplete = async (audioBlob: Blob | null, imageBlob: Blob | null) => {
    if (!audioBlob && !imageBlob) return;
    
    setAppState(AppState.PROCESSING);
    setErrorMsg(null);
    
    try {
      const data = await analyzeMedicalAudio(audioBlob, imageBlob, selectedLanguage, profile);
      setReport(data);
      saveToHistory(data);
      setAppState(AppState.RESULTS);
    } catch (err) {
      console.error(err);
      setErrorMsg("Something went wrong analyzing the input. Please ensure you have internet connection and try again.");
      setAppState(AppState.ERROR);
    }
  };

  const handleTranslateReport = async (targetLang: string) => {
      if (!report) return;
      setIsTranslating(true);
      try {
          const translatedReport = await translateExistingReport(report, targetLang);
          setReport(translatedReport);
          saveToHistory(translatedReport);
      } catch (e) {
          console.error("Translation failed", e);
          alert("Translation failed. Please try again.");
      } finally {
          setIsTranslating(false);
      }
  };

  const resetApp = () => {
    setReport(null);
    setAppState(AppState.IDLE);
    setErrorMsg(null);
    setShowChat(false);
    setIsTranslating(false);
    window.speechSynthesis.cancel();
    localStorage.removeItem(LAST_SESSION_KEY);
  };

  const loadFromHistory = (item: MedicalReport) => {
    setReport(item);
    setAppState(AppState.RESULTS);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans selection:bg-blue-100">
      
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50 no-print">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-2 cursor-pointer" onClick={resetApp}>
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
              <Stethoscope className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-lg font-bold text-slate-800 tracking-tight">DocTranslator</h1>
          </div>
          
          {/* Header Controls */}
          <div className="flex items-center space-x-2">
            
            {/* Language Selector (Only when IDLE) */}
            {appState === AppState.IDLE && (
                <div className="hidden sm:flex items-center space-x-2 bg-slate-100 rounded-full px-3 py-1.5">
                    <Globe2 className="w-4 h-4 text-slate-500" />
                    <select 
                    value={selectedLanguage}
                    onChange={(e) => setSelectedLanguage(e.target.value)}
                    className="bg-transparent border-none text-sm font-medium text-slate-700 focus:ring-0 cursor-pointer outline-none"
                    >
                    {SUPPORTED_LANGUAGES.map(lang => (
                        <option key={lang.code} value={lang.name}>
                        {lang.name}
                        </option>
                    ))}
                    </select>
                </div>
            )}

            {/* Profile Button */}
            <button 
                onClick={() => setShowProfile(true)}
                className={`p-2 rounded-full transition-colors ${profile?.name ? 'text-blue-600 bg-blue-50' : 'text-slate-600 hover:bg-slate-100'}`}
                title="Patient Profile"
            >
                <User className="w-5 h-5" />
            </button>

            {/* History Button (Small Icon in Header) */}
            {history.length > 0 && appState === AppState.IDLE && (
                <button 
                  onClick={() => setAppState(AppState.HISTORY)}
                  className="p-2 text-slate-600 hover:bg-slate-100 rounded-full"
                  title="History"
                >
                  <History className="w-5 h-5" />
                </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-8">
        
        {/* Intro / Welcome */}
        {appState === AppState.IDLE && (
          <div className="text-center mb-10 space-y-4">
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight">
              Medical jargon, <br />
              <span className="text-blue-600">simplified.</span>
            </h2>
            <p className="text-lg text-slate-600 max-w-md mx-auto">
              Record your doctor's visit or scan a prescription to get a simple explanation, medication schedule, and care instructions.
            </p>
            {profile?.name && (
                <div className="inline-block bg-blue-50 text-blue-800 px-4 py-1.5 rounded-full text-sm font-medium">
                    Translating for {profile.name}
                </div>
            )}
            
            {/* Prominent History Navigation Button */}
            {history.length > 0 && (
                 <div className="pt-2">
                    <button 
                        onClick={() => setAppState(AppState.HISTORY)}
                        className="inline-flex items-center space-x-2 text-blue-600 font-semibold hover:text-blue-700 transition-colors bg-white px-5 py-2.5 rounded-full border border-blue-100 shadow-sm hover:shadow-md active:scale-95"
                    >
                        <History className="w-4 h-4" />
                        <span>View Past Visits ({history.length})</span>
                    </button>
                 </div>
            )}
          </div>
        )}

        {/* Processing State */}
        {appState === AppState.PROCESSING && (
           <div className="flex flex-col items-center justify-center py-20 text-center space-y-6 animate-fade-in">
              <div className="relative">
                <div className="w-20 h-20 border-4 border-blue-100 border-t-blue-600 rounded-full animate-spin"></div>
                <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2">
                   <Stethoscope className="w-8 h-8 text-blue-600" />
                </div>
              </div>
              <div>
                <h3 className="text-xl font-bold text-slate-800">Analyzing...</h3>
                <p className="text-slate-500">Processing your input {selectedLanguage !== 'English' ? `and translating to ${selectedLanguage}` : ''}...</p>
              </div>
           </div>
        )}

        {/* Error State */}
        {appState === AppState.ERROR && (
          <div className="flex flex-col items-center justify-center py-10 text-center space-y-4">
             <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center">
                <AlertCircle className="w-8 h-8 text-red-500" />
             </div>
             <div>
                <h3 className="text-lg font-bold text-slate-800">Analysis Failed</h3>
                <p className="text-slate-500 max-w-xs mx-auto">{errorMsg}</p>
             </div>
             <button 
                onClick={resetApp}
                className="px-6 py-2 bg-slate-900 text-white rounded-full font-medium hover:bg-slate-800 transition-colors"
             >
                Try Again
             </button>
          </div>
        )}

        {/* History View */}
        {appState === AppState.HISTORY && (
          <div className="space-y-6">
            <div className="flex items-center justify-between mb-4">
               <h2 className="text-2xl font-bold text-slate-800">Past Visits</h2>
               <button onClick={() => setAppState(AppState.IDLE)} className="text-blue-600 font-medium hover:underline">
                 Start New
               </button>
            </div>
            
            <div className="space-y-3">
              {history.map((item) => (
                <div 
                  key={item.id} 
                  onClick={() => loadFromHistory(item)}
                  className="bg-white p-4 rounded-xl shadow-sm border border-slate-100 hover:border-blue-200 cursor-pointer transition-all flex items-center justify-between group"
                >
                  <div>
                    <div className="font-semibold text-slate-800 mb-1">
                      {new Date(item.date).toLocaleDateString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}
                    </div>
                    <p className="text-slate-500 text-sm line-clamp-1">{item.summary}</p>
                    <div className="flex gap-2 mt-2">
                       <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">{item.language}</span>
                       <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">{item.medicationSchedule.length} Meds</span>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-blue-500" />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Main Interface */}
        {(appState === AppState.IDLE || appState === AppState.RECORDING) && (
          <Recorder 
            onRecordingComplete={handleRecordingComplete}
            isProcessing={false}
          />
        )}

        {/* Results */}
        {appState === AppState.RESULTS && report && (
          <ReportView 
            report={report} 
            onReset={resetApp} 
            onBackToHistory={history.length > 0 ? () => setAppState(AppState.HISTORY) : undefined}
            onOpenChat={() => setShowChat(true)}
            onTranslate={handleTranslateReport}
            isTranslating={isTranslating}
          />
        )}

        {/* Overlays */}
        {showChat && report && (
            <ChatInterface 
                report={report} 
                onClose={() => setShowChat(false)} 
            />
        )}

        {showProfile && (
            <ProfileSettings 
                currentProfile={profile}
                onSave={handleSaveProfile}
                onClose={() => setShowProfile(false)}
            />
        )}

      </main>

      {/* Footer Disclaimer */}
      <footer className="py-6 text-center text-slate-400 text-xs px-4 no-print">
        <p>AI can make mistakes. This is a tool to help understanding, not a replacement for professional medical advice. Always check with your doctor.</p>
      </footer>

    </div>
  );
};

export default App;