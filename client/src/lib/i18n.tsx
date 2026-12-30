import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export type Lang = 'en' | 'ta';

const STORAGE_KEY = 'thunivu-lang';

/**
 * Lightweight bilingual UI dictionary (English + natural Tamil).
 * NOTE: Tamil copy is a first pass and flagged for native Tamil speaker review
 * before a real student pilot (see headsup.md).
 * Engineering terms and English speaking prompts intentionally remain in English.
 */
const MESSAGES = {
  // Header & nav
  'nav.aboutDemo': { en: 'About demo', ta: 'டெமோ பற்றி' },
  'nav.lowData': { en: 'Low-data', ta: 'குறைந்த தரவு' },
  'nav.lowDataOn': { en: 'Low-data on', ta: 'குறைந்த தரவு இயக்கத்தில்' },
  'nav.wordBank': { en: 'Word bank', ta: 'சொல் வங்கி' },
  'nav.history': { en: 'History', ta: 'வரலாறு' },
  'nav.faculty': { en: 'Faculty', ta: 'ஆசிரியர்' },
  'nav.dashboard': { en: 'Dashboard', ta: 'முகப்புப் பலகை' },
  'nav.signOut': { en: 'Sign out', ta: 'வெளியேறு' },
  'nav.logIn': { en: 'Log in', ta: 'உள்நுழை' },
  'nav.signUp': { en: 'Sign up', ta: 'பதிவு செய்' },

  // Landing
  'landing.badge': {
    en: 'For Tamil-medium engineering students',
    ta: 'தமிழ் வழிப் பொறியியல் மாணவர்களுக்காக',
  },
  'landing.headline': {
    en: 'Practice engineering English in small, safe circles.',
    ta: 'சிறிய, பாதுகாப்பான குழுக்களில் பொறியியல் ஆங்கிலம் பழகுங்கள்.',
  },
  'landing.subcopy': {
    en: 'Explain real syllabus concepts from Physics, Python, Circuits, and C. Whenever you freeze, tap Need help to organize Tamil thoughts into clear English cues.',
    ta: 'Physics, Python, Circuits மற்றும் C பாடக்கருத்துகளைச் சொல்லிப் பழகுங்கள். தயங்கும்போது Need help அழுத்தித் தமிழ் எண்ணங்களைத் தெளிவான ஆங்கிலக் குறிப்புகளாக மாற்றலாம்.',
  },
  'landing.tryDemo': { en: 'Try Demo Session', ta: 'டெமோ அமர்வை முயற்சி' },
  'landing.studentLogin': { en: 'Student Login', ta: 'மாணவர் உள்நுழைவு' },
  'landing.facultyLogin': { en: 'Faculty Login', ta: 'ஆசிரியர் உள்நுழைவு' },
  'landing.noteAvatar': { en: 'Avatar anonymity', ta: 'அவதார் தனியுரிமை' },
  'landing.noteNoVideo': { en: 'No video', ta: 'வீடியோ இல்லை' },
  'landing.noteRounds': { en: '15-minute rounds', ta: '15 நிமிடச் சுற்றுகள்' },

  // Auth
  'login.title': { en: 'Sign in to Thunivu', ta: 'துணிவு-இல் உள்நுழையுங்கள்' },
  'login.facultyTitle': { en: 'Faculty sign in', ta: 'ஆசிரியர் உள்நுழைவு' },
  'login.subtitle': {
    en: 'Continue your speaking circles, private notes, and viva practice.',
    ta: 'உங்கள் பேச்சுக் குழுக்கள், தனிப்பட்ட குறிப்புகள் மற்றும் viva பயிற்சியைத் தொடருங்கள்.',
  },
  'login.email': { en: 'College email', ta: 'கல்லூரி மின்னஞ்சல்' },
  'login.password': { en: 'Password', ta: 'கடவுச்சொல்' },
  'login.submit': { en: 'Sign in', ta: 'உள்நுழை' },
  'login.submitting': { en: 'Signing in…', ta: 'உள்நுழைகிறது…' },
  'login.forgot': { en: 'Forgot password?', ta: 'கடவுச்சொல் மறந்ததா?' },
  'login.create': { en: 'Create an account', ta: 'கணக்கு உருவாக்கு' },

  // Register
  'register.title': { en: 'Create your Thunivu account', ta: 'உங்கள் துணிவு கணக்கை உருவாக்குங்கள்' },
  'register.submit': { en: 'Create account', ta: 'கணக்கை உருவாக்கு' },

  // Dashboard
  'dashboard.student': { en: 'Student dashboard', ta: 'மாணவர் முகப்பு' },
  'dashboard.faculty': { en: 'Faculty dashboard', ta: 'ஆசிரியர் முகப்பு' },
  'dashboard.guest': { en: 'Guest preview', ta: 'விருந்தினர் முன்னோட்டம்' },
  'dashboard.welcome': { en: 'Welcome to Thunivu', ta: 'துணிவிற்கு வரவேற்கிறோம்' },
  'dashboard.editProfile': { en: 'Edit profile', ta: 'சுயவிவரத்தைத் திருத்து' },

  // Role cards
  'role.explainer': {
    en: 'Explain the main idea clearly in short English sentences.',
    ta: 'முக்கியக் கருத்தைச் சிறிய ஆங்கில வாக்கியங்களில் தெளிவாக விளக்குங்கள்.',
  },
  'role.questioner': {
    en: 'Ask one clear why or what-if question to check understanding.',
    ta: 'புரிதலைச் சரிபார்க்க ஒரு தெளிவான why அல்லது what-if கேள்வி கேளுங்கள்.',
  },
  'role.summarizer': {
    en: 'Wrap up the key takeaway in 2 or 3 crisp sentences.',
    ta: 'முக்கியச் சாரத்தை 2 அல்லது 3 சுருக்கமான வாக்கியங்களில் தொகுத்துக் கூறுங்கள்.',
  },

  // Scaffolder
  'scaffolder.open': { en: 'Need help', ta: 'உதவி தேவை' },
  'scaffolder.title': { en: 'Tamil thought scaffolder', ta: 'தமிழ் எண்ண வழிகாட்டி' },
  'scaffolder.hideTamil': { en: 'Hide Tamil', ta: 'தமிழை மறை' },
  'scaffolder.showTamil': { en: 'Show Tamil', ta: 'தமிழைக் காட்டு' },
  'scaffolder.hearIt': { en: 'Hear it', ta: 'கேட்டுப் பார்' },

  // Empty states
  'empty.history': {
    en: 'You haven’t completed a circle yet.',
    ta: 'நீங்கள் இன்னும் எந்தக் குழுவையும் முடிக்கவில்லை.',
  },
  'empty.viva': {
    en: 'No completed viva sessions yet. Practice privately anytime with Dr. Arivu.',
    ta: 'நிறைவடைந்த viva அமர்வுகள் இன்னும் இல்லை. Dr. Arivu உடன் எப்போதும் தனியாகப் பழகலாம்.',
  },
  'empty.wordBank': {
    en: 'Your word bank is empty',
    ta: 'உங்கள் சொல் வங்கி காலியாக உள்ளது',
  },

  // Minutes Box (first-pass Tamil — flagged for native speaker review)
  'minutes.title': { en: 'Minutes Box', ta: 'சுருக்கப் பெட்டி' },
  'minutes.active': { en: 'Minutes Box active', ta: 'சுருக்கப் பெட்டி இயக்கத்தில்' },
  'minutes.optIn': { en: 'Consent to summary', ta: 'சுருக்கத்திற்கு ஒப்புதல்' },
  'minutes.stop': { en: 'Stop', ta: 'நிறுத்து' },
  'minutes.offHint': {
    en: 'Off by default. LiveKit never records; starts only when everyone consents.',
    ta: 'இயல்பாக நிறுத்தப்பட்டுள்ளது. LiveKit பதிவு செய்யாது; அனைவரும் ஒப்புக்கொண்டால் மட்டுமே தொடங்கும்.',
  },
} as const;

export type MessageKey = keyof typeof MESSAGES;

interface I18nContextValue {
  lang: Lang;
  setLang: (next: Lang) => void;
  toggleLang: () => void;
  t: (key: MessageKey) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function readInitialLang(): Lang {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === 'ta' ? 'ta' : 'en';
  } catch {
    return 'en';
  }
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readInitialLang);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => {
      const next: Lang = prev === 'en' ? 'ta' : 'en';
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.dataset.lang = lang;
  }, [lang]);

  const t = useCallback(
    (key: MessageKey) => MESSAGES[key][lang],
    [lang],
  );

  return (
    <I18nContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider.');
  return ctx;
}
