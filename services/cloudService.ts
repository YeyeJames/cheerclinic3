
import { DataService } from './dataService';
import { initializeApp, getApp, getApps } from 'firebase/app';
import { getFirestore, doc, setDoc, onSnapshot } from 'firebase/firestore';
import { firebaseConfig, isFirebaseConfigured } from './firebaseConfig';

export type SyncStatus = 'idle' | 'syncing' | 'success' | 'error';

// 只有在配置正確時才初始化
let db: any = null;

const initFirebase = () => {
  if (!isFirebaseConfigured()) return null;
  
  try {
    const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
    return getFirestore(app);
  } catch (error) {
    console.error("Firebase initialization failed:", error);
    return null;
  }
};

// 延遲取得 db 以確保模組載入順序
const getDb = () => {
    if (!db) {
        db = initFirebase();
    }
    return db;
};

const CLINIC_DOC_REF = 'clinics/cheer-clinic-main';

export const CloudService = {
  uploadData: async (data?: any): Promise<boolean> => {
    const database = getDb();
    if (!database) return Promise.resolve(true);

    const payload = data || DataService.getAllData();
    
    try {
      const docRef = doc(database, CLINIC_DOC_REF);
      await setDoc(docRef, {
        ...payload,
        lastUpdated: new Date().toISOString(),
        updatedBy: 'System' 
      });
      return true;
    } catch (error) {
      console.error('Cloud upload error:', error);
      throw error;
    }
  },

  subscribeToClinicData: (onDataUpdate: (data: any) => void) => {
    const database = getDb();
    if (!database) return () => {};

    try {
        const docRef = doc(database, CLINIC_DOC_REF);
        const unsubscribe = onSnapshot(docRef, (docSnap) => {
          if (docSnap.exists()) {
            onDataUpdate(docSnap.data());
          }
        }, (error) => {
          console.error("Cloud subscription error:", error);
        });
        return unsubscribe;
    } catch (e) {
        console.error("Failed to setup cloud subscription:", e);
        return () => {};
    }
  }
};
