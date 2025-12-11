import React, { useState, useEffect } from 'react';
import { X, User, Save, AlertCircle } from 'lucide-react';
import { PatientProfile } from '../types';

interface ProfileSettingsProps {
  currentProfile: PatientProfile | null;
  onSave: (profile: PatientProfile) => void;
  onClose: () => void;
}

const ProfileSettings: React.FC<ProfileSettingsProps> = ({ currentProfile, onSave, onClose }) => {
  const [formData, setFormData] = useState<PatientProfile>({
    name: '',
    age: '',
    conditions: '',
    allergies: ''
  });

  useEffect(() => {
    if (currentProfile) {
      setFormData(currentProfile);
    }
  }, [currentProfile]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData(prev => ({
      ...prev,
      [e.target.name]: e.target.value
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(formData);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl animate-fade-in-up overflow-hidden">
        <div className="bg-slate-800 p-4 flex justify-between items-center text-white">
          <div className="flex items-center space-x-2">
            <User className="w-5 h-5" />
            <h3 className="font-bold text-lg">Patient Profile</h3>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-slate-700 rounded-full transition-colors">
            <X className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="bg-blue-50 border border-blue-100 p-3 rounded-lg flex items-start space-x-2 text-sm text-blue-800">
             <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
             <p>This information helps the AI check for drug interactions or provide specific warnings (e.g., sugar in syrup for diabetics).</p>
          </div>

          <div className="grid grid-cols-2 gap-4">
             <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Name</label>
                <input
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="John Doe"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none"
                />
             </div>
             <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Age</label>
                <input
                  name="age"
                  value={formData.age}
                  onChange={handleChange}
                  placeholder="e.g. 65"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none"
                />
             </div>
          </div>

          <div>
             <label className="block text-sm font-medium text-slate-700 mb-1">Medical Conditions</label>
             <textarea
               name="conditions"
               value={formData.conditions}
               onChange={handleChange}
               placeholder="e.g. Diabetes, High Blood Pressure, Asthma"
               rows={2}
               className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none resize-none"
             />
          </div>

          <div>
             <label className="block text-sm font-medium text-slate-700 mb-1">Allergies</label>
             <textarea
               name="allergies"
               value={formData.allergies}
               onChange={handleChange}
               placeholder="e.g. Penicillin, Peanuts"
               rows={2}
               className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none resize-none"
             />
          </div>

          <button 
            type="submit"
            className="w-full flex items-center justify-center space-x-2 bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-xl transition-all shadow-md"
          >
            <Save className="w-5 h-5" />
            <span>Save Profile</span>
          </button>
        </form>
      </div>
    </div>
  );
};

export default ProfileSettings;