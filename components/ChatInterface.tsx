import React, { useState, useRef, useEffect } from 'react';
import { Chat } from "@google/genai";
import { ChatMessage, MedicalReport, SUPPORTED_LANGUAGES } from '../types';
import { createChatSession } from '../services/gemini';
import { Send, X, Bot, User, Loader2, Mic, MicOff, Volume2, StopCircle } from 'lucide-react';

interface ChatInterfaceProps {
    report: MedicalReport;
    onClose: () => void;
}

const ChatInterface: React.FC<ChatInterfaceProps> = ({ report, onClose }) => {
    const [messages, setMessages] = useState<ChatMessage[]>([
        { role: 'model', text: `Hi! I've studied your visit summary. Do you have any specific questions about your medications or what the doctor said?` }
    ]);
    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [chatSession, setChatSession] = useState<Chat | null>(null);
    const [isListening, setIsListening] = useState(false);
    const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);
    
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const recognitionRef = useRef<any>(null);
    const isVoiceModeRef = useRef(false); // To track if the current send was triggered by voice

    useEffect(() => {
        try {
            const session = createChatSession(report);
            setChatSession(session);
        } catch (e) {
            console.error("Failed to init chat", e);
        }

        // Cleanup speech synthesis on unmount
        return () => {
            window.speechSynthesis.cancel();
            if (recognitionRef.current) {
                recognitionRef.current.stop();
            }
        };
    }, [report]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);

    const getVoiceCode = () => {
        const lang = SUPPORTED_LANGUAGES.find(l => l.name === report.language);
        return lang ? lang.voiceCode : 'en-US';
    };

    const handleSpeak = (text: string, index: number) => {
        if ('speechSynthesis' in window) {
            window.speechSynthesis.cancel();
            
            if (speakingIndex === index) {
                setSpeakingIndex(null); // Stop if clicking same button
                return;
            }

            const utterance = new SpeechSynthesisUtterance(text);
            utterance.lang = getVoiceCode();
            
            utterance.onend = () => setSpeakingIndex(null);
            utterance.onerror = () => setSpeakingIndex(null);

            setSpeakingIndex(index);
            window.speechSynthesis.speak(utterance);
        }
    };

    const toggleListening = () => {
        const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        
        if (!SpeechRecognition) {
            alert("Voice recognition is not supported in this browser.");
            return;
        }

        if (isListening) {
            recognitionRef.current?.stop();
            setIsListening(false);
            return;
        }

        const recognition = new SpeechRecognition();
        recognition.lang = getVoiceCode();
        recognition.continuous = false;
        recognition.interimResults = false;

        recognition.onstart = () => {
            setIsListening(true);
            isVoiceModeRef.current = true;
        };

        recognition.onresult = (event: any) => {
            const transcript = event.results[0][0].transcript;
            setInput(transcript);
            // Auto-send after a brief pause to allow user to see what was heard
            setTimeout(() => {
                handleSend(transcript, true);
            }, 500);
        };

        recognition.onerror = (event: any) => {
            console.error("Speech recognition error", event.error);
            setIsListening(false);
        };

        recognition.onend = () => {
            setIsListening(false);
        };

        recognitionRef.current = recognition;
        recognition.start();
    };

    const handleSend = async (overrideText?: string, isVoiceData: boolean = false) => {
        const textToSend = overrideText || input;
        
        if (!textToSend.trim() || !chatSession || isLoading) return;

        // Reset inputs
        setInput('');
        setIsListening(false);
        
        // Optimistic Update
        const newMessages = [...messages, { role: 'user' as const, text: textToSend }];
        setMessages(newMessages);
        setIsLoading(true);

        try {
            const response = await chatSession.sendMessage({ message: textToSend });
            const responseText = response.text || "I'm sorry, I couldn't understand that.";
            
            setMessages(prev => [...prev, { role: 'model', text: responseText }]);

            // If the request came from voice (or the user spoke into the mic for this turn), speak the response
            if (isVoiceModeRef.current || isVoiceData) {
                // The index of the new message will be length of previous messages + 1 (user) + 0 (model is being added now, so it's the last one)
                // Actually easier to just fire speak immediately
                setTimeout(() => {
                    handleSpeak(responseText, newMessages.length + 1); // +1 because we added user msg, then model msg
                }, 100);
            }
        } catch (e) {
            console.error(e);
            setMessages(prev => [...prev, { role: 'model', text: "Sorry, I'm having trouble connecting right now." }]);
        } finally {
            setIsLoading(false);
            // Reset voice mode flag after transaction is complete if it wasn't a continuous conversation
            if (!isVoiceData) isVoiceModeRef.current = false;
        }
    };

    return (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-md h-[600px] max-h-[90vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-fade-in-up">
                
                {/* Header */}
                <div className="bg-blue-600 p-4 flex justify-between items-center text-white">
                    <div className="flex items-center space-x-2">
                        <Bot className="w-6 h-6" />
                        <h3 className="font-bold text-lg">Ask the Assistant</h3>
                    </div>
                    <button onClick={onClose} className="p-1 hover:bg-blue-700 rounded-full transition-colors">
                        <X className="w-6 h-6" />
                    </button>
                </div>

                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50">
                    {messages.map((msg, idx) => (
                        <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                            <div className={`flex items-end space-x-2 max-w-[85%] ${msg.role === 'user' ? 'flex-row-reverse space-x-reverse' : 'flex-row'}`}>
                                
                                {/* Message Bubble */}
                                <div className={`p-3 rounded-2xl text-sm relative group ${
                                    msg.role === 'user' 
                                        ? 'bg-blue-600 text-white rounded-br-none' 
                                        : 'bg-white text-slate-700 shadow-sm border border-slate-100 rounded-bl-none'
                                }`}>
                                    {msg.text}
                                </div>

                                {/* Play Button */}
                                <button 
                                    onClick={() => handleSpeak(msg.text, idx)}
                                    className={`p-1.5 rounded-full transition-colors flex-shrink-0 ${
                                        speakingIndex === idx 
                                            ? 'bg-red-100 text-red-500' 
                                            : 'bg-slate-200 text-slate-500 hover:bg-slate-300'
                                    }`}
                                    title="Listen"
                                >
                                    {speakingIndex === idx ? (
                                        <StopCircle className="w-3 h-3" />
                                    ) : (
                                        <Volume2 className="w-3 h-3" />
                                    )}
                                </button>
                            </div>
                        </div>
                    ))}
                    
                    {isLoading && (
                         <div className="flex justify-start">
                            <div className="bg-white p-3 rounded-2xl rounded-bl-none shadow-sm border border-slate-100 flex items-center space-x-2">
                                <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
                                <span className="text-xs text-slate-400">Thinking...</span>
                            </div>
                         </div>
                    )}
                    <div ref={messagesEndRef} />
                </div>

                {/* Input */}
                <div className="p-4 bg-white border-t border-slate-100">
                    <div className="flex items-center space-x-2">
                        
                        <button 
                            onClick={toggleListening}
                            className={`p-3 rounded-full transition-all duration-200 flex-shrink-0 ${
                                isListening 
                                    ? 'bg-red-500 text-white animate-pulse shadow-lg scale-110' 
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                            title="Speak"
                        >
                            {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                        </button>

                        <input
                            type="text"
                            value={input}
                            onChange={(e) => {
                                setInput(e.target.value);
                                isVoiceModeRef.current = false; // Reset voice mode if user types
                            }}
                            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                            placeholder={isListening ? "Listening..." : "Type or speak..."}
                            disabled={isListening}
                            className="flex-1 bg-slate-100 border-none rounded-full px-4 py-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none disabled:bg-slate-50"
                        />
                        
                        <button 
                            onClick={() => handleSend()}
                            disabled={isLoading || (!input.trim() && !isListening)}
                            className="p-3 bg-blue-600 text-white rounded-full hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-md"
                        >
                            <Send className="w-5 h-5" />
                        </button>
                    </div>
                </div>

            </div>
        </div>
    );
};

export default ChatInterface;