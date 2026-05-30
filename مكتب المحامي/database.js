/**
 * LawFirmDB - نظام قاعدة البيانات المحلية لإدارة مكتب المحاماة
 * يعتمد على IndexedDB لتخزين البيانات محلياً بشكل دائم وآمن في المتصفح.
 */

const DB_NAME = 'LawFirmDB';
const DB_VERSION = 2;

class LawFirmDB {
  constructor() {
    this.db = null;
  }

  /**
   * تهيئة قاعدة البيانات وإنشاء الجداول (Stores) إذا لم تكن موجودة
   */
  init() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onerror = (event) => {
        console.error("خطأ في فتح قاعدة البيانات:", event.target.error);
        reject(event.target.error);
      };

      request.onsuccess = (event) => {
        this.db = event.target.result;
        console.log("تم الاتصال بقاعدة البيانات بنجاح.");
        resolve(this.db);
      };

      request.onupgradeneeded = (event) => {
        const db = event.target.result;

        // جدول العملاء
        if (!db.objectStoreNames.contains('clients')) {
          db.createObjectStore('clients', { keyPath: 'id', autoIncrement: true });
        }

        // جدول القضايا
        if (!db.objectStoreNames.contains('cases')) {
          db.createObjectStore('cases', { keyPath: 'id', autoIncrement: true });
        }

        // جدول الجلسات
        if (!db.objectStoreNames.contains('sessions')) {
          db.createObjectStore('sessions', { keyPath: 'id', autoIncrement: true });
        }

        // جدول الحسابات (إيرادات ومصاريف)
        if (!db.objectStoreNames.contains('financials')) {
          db.createObjectStore('financials', { keyPath: 'id', autoIncrement: true });
        }

        // جدول المهام
        if (!db.objectStoreNames.contains('tasks')) {
          db.createObjectStore('tasks', { keyPath: 'id', autoIncrement: true });
        }

        // جدول الإعدادات العامة للمكتب
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }

        // جدول المرفقات والملفات المؤرشفة للقضايا
        if (!db.objectStoreNames.contains('attachments')) {
          db.createObjectStore('attachments', { keyPath: 'id', autoIncrement: true });
        }
      };
    });
  }

  /**
   * الحصول على كافة البيانات من جدول معين
   */
  getAll(storeName) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction(storeName, 'readonly');
      const store = transaction.objectStore(storeName);
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * الحصول على سجل محدد بالمعرف
   */
  getById(storeName, id) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction(storeName, 'readonly');
      const store = transaction.objectStore(storeName);
      const request = store.get(Number(id));

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * إضافة سجل جديد
   */
  add(storeName, item) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction(storeName, 'readwrite');
      const store = transaction.objectStore(storeName);
      
      // إزالة حقل المعرف id إذا كان فارغاً ليقوم النظام بتوليده تلقائياً
      if (item.id === undefined || item.id === null || item.id === '') {
        delete item.id;
      }
      
      const request = store.add(item);

      request.onsuccess = (event) => {
        item.id = event.target.result;
        resolve(item);
      };
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * تحديث سجل موجود
   */
  update(storeName, item) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction(storeName, 'readwrite');
      const store = transaction.objectStore(storeName);
      
      // التأكد من أن المعرف رقمي للجداول التلقائية
      if (item.id && typeof item.id === 'string' && storeName !== 'settings') {
        item.id = Number(item.id);
      }
      
      const request = store.put(item);

      request.onsuccess = () => resolve(item);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * حذف سجل محدد
   */
  delete(storeName, id) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction(storeName, 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.delete(Number(id));

      request.onsuccess = () => resolve(true);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * قراءة قيمة إعداد معين
   */
  getSetting(key, defaultValue = '') {
    return new Promise((resolve) => {
      const transaction = this.db.transaction('settings', 'readonly');
      const store = transaction.objectStore('settings');
      const request = store.get(key);

      request.onsuccess = () => {
        if (request.result) {
          resolve(request.result.value);
        } else {
          resolve(defaultValue);
        }
      };
      request.onerror = () => resolve(defaultValue);
    });
  }

  /**
   * حفظ إعداد معين
   */
  setSetting(key, value) {
    return this.update('settings', { key, value });
  }

  /**
   * مسح جميع البيانات من الجداول بالكامل (إعادة تهيئة)
   */
  clearAll() {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction(
        ['clients', 'cases', 'sessions', 'financials', 'tasks', 'settings', 'attachments'], 
        'readwrite'
      );
      
      transaction.objectStore('clients').clear();
      transaction.objectStore('cases').clear();
      transaction.objectStore('sessions').clear();
      transaction.objectStore('financials').clear();
      transaction.objectStore('tasks').clear();
      transaction.objectStore('settings').clear();
      transaction.objectStore('attachments').clear();

      transaction.oncomplete = () => resolve(true);
      transaction.onerror = () => reject(transaction.error);
    });
  }
}

// تصدير كائن قاعدة البيانات لاستخدامه في التطبيق
const dbManager = new LawFirmDB();
