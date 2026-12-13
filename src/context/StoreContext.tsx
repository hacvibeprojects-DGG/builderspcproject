import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile as updateFirebaseAuthProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  compressImageForFirestore,
  db as firestoreDb,
  googleProvider,
  handleFirestoreError,
  OperationType,
  toIsoString,
} from '../firebase';
import type {
  AdminSettings,
  Announcement,
  AppNotification,
  AuditLog,
  Booking,
  BookingItem,
  BookingStatus,
  FinalPaymentMethod,
  MenuItem,
  Restaurant,
  RestaurantTable,
  Review,
  TableSlot,
  User,
  UserFavorites,
  UserRole,
  WaitZeroDatabase,
  WhatsAppMessageEntry,
  WhatsAppSettings,
} from '../types/waitzero';
import { calculateRefundForCancel, formatPakPhone } from '../utils/validators';
import {
  buildBookingTemplateVars,
  DEFAULT_WHATSAPP_TEMPLATES,
  getWhatsAppSenderLabel,
  renderWhatsAppTemplate,
} from '../utils/whatsapp';

const EMPTY_ADMIN_SETTINGS: AdminSettings = {
  platformName: 'WaitZero',
  supportEmail: '',
  supportWhatsApp: '',
  commissionPercent: 5,
  freePrice: 0,
  proPrice: 4999,
  proStatus: 'Coming Soon',
  defaultCity: 'Islamabad',
  setupComplete: false,
};

const EMPTY_DB: WaitZeroDatabase = {
  users: [],
  restaurants: [],
  menus: [],
  tables: [],
  tableSlots: [],
  bookings: [],
  notifications: [],
  reviews: [],
  whatsappSettings: [],
  adminSettings: EMPTY_ADMIN_SETTINGS,
  announcements: [],
  auditLogs: [],
  favorites: [],
};

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function makeSlotDocId(restaurantId: string, date: string, time: string, tableId: string): string {
  const safeTime = time.replace(/[^a-zA-Z0-9]/g, '');
  const safeRest = restaurantId.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeTbl = tableId.replace(/[^a-zA-Z0-9_-]/g, '');
  return `${safeRest}_${date}_${safeTime}_${safeTbl}`.slice(0, 120);
}

function mapUserDoc(id: string, data: Record<string, unknown>): User {
  return {
    id,
    name: String(data.name || ''),
    phone: String(data.phone || ''),
    email: String(data.email || ''),
    role: (data.role as UserRole) || 'customer',
    city: String(data.city || 'Islamabad'),
    plan: (data.plan as User['plan']) || 'Free',
    loyaltyPoints: Number(data.loyaltyPoints || 0),
    favoriteCuisine: data.favoriteCuisine ? String(data.favoriteCuisine) : undefined,
    dietaryPreference: data.dietaryPreference as User['dietaryPreference'] | undefined,
    savedPaymentMethods: Array.isArray(data.savedPaymentMethods)
      ? (data.savedPaymentMethods as User['savedPaymentMethods'])
      : [],
    createdAt: toIsoString(data.createdAt),
    isBlocked: Boolean(data.isBlocked),
  };
}

function mapRestaurantDoc(id: string, data: Record<string, unknown>): Restaurant {
  return {
    id,
    ownerId: String(data.ownerId || ''),
    name: String(data.name || ''),
    address: String(data.address || ''),
    city: String(data.city || 'Islamabad'),
    cuisine: Array.isArray(data.cuisine) ? data.cuisine.map(String) : ['Desi'],
    openingHours: String(data.openingHours || '12:00 - 23:00'),
    openTime: String(data.openTime || '12:00'),
    closeTime: String(data.closeTime || '23:00'),
    phone: String(data.phone || ''),
    mapsLink: String(data.mapsLink || ''),
    placeId: data.placeId ? String(data.placeId) : undefined,
    lat: typeof data.lat === 'number' ? data.lat : undefined,
    lng: typeof data.lng === 'number' ? data.lng : undefined,
    description: String(data.description || ''),
    logo: data.logo ? String(data.logo) : undefined,
    easypaisaNumber: String(data.easypaisaNumber || ''),
    jazzcashNumber: String(data.jazzcashNumber || ''),
    accountTitle: String(data.accountTitle || ''),
    status: (data.status as Restaurant['status']) || 'Draft',
    suspendReason: data.suspendReason ? String(data.suspendReason) : undefined,
    isLive: Boolean(data.isLive),
    createdAt: toIsoString(data.createdAt),
  };
}

function mapBookingDoc(id: string, data: Record<string, unknown>): Booking {
  return {
    id,
    customerId: String(data.customerId || ''),
    customerName: data.customerName ? String(data.customerName) : undefined,
    customerPhone: data.customerPhone ? String(data.customerPhone) : undefined,
    restaurantId: String(data.restaurantId || ''),
    restaurantOwnerId: data.restaurantOwnerId ? String(data.restaurantOwnerId) : undefined,
    date: String(data.date || ''),
    time: String(data.time || ''),
    guests: Number(data.guests || 1),
    tableId: String(data.tableId || ''),
    items: Array.isArray(data.items) ? (data.items as BookingItem[]) : [],
    subtotal: Number(data.subtotal || 0),
    discountPKR: Number(data.discountPKR || 0),
    pointsUsed: Number(data.pointsUsed || 0),
    total: Number(data.total || 0),
    advanceDue: Number(data.advanceDue || 0),
    advancePaid: Number(data.advancePaid || 0),
    remaining: Number(data.remaining || 0),
    paymentMethod: (data.paymentMethod as Booking['paymentMethod']) || 'Easypaisa',
    finalPaymentMethod: data.finalPaymentMethod as FinalPaymentMethod | undefined,
    transactionId: String(data.transactionId || ''),
    screenshotUrl: String(data.screenshotUrl || ''),
    geminiStatus: (data.geminiStatus as Booking['geminiStatus']) || 'Pending',
    geminiConfidence: Number(data.geminiConfidence || 0),
    geminiChecks: data.geminiChecks as Booking['geminiChecks'] | undefined,
    status: (data.status as BookingStatus) || 'Ordered',
    rejectionReason: data.rejectionReason ? String(data.rejectionReason) : undefined,
    refundAmount: typeof data.refundAmount === 'number' ? data.refundAmount : undefined,
    cancelReason: data.cancelReason ? String(data.cancelReason) : undefined,
    whatsappLog: Array.isArray(data.whatsappLog) ? (data.whatsappLog as WhatsAppMessageEntry[]) : [],
    arrivedAt: data.arrivedAt ? String(data.arrivedAt) : undefined,
    prepStartedAt: data.prepStartedAt ? String(data.prepStartedAt) : undefined,
    completedAt: data.completedAt ? String(data.completedAt) : undefined,
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

interface StoreContextValue {
  db: WaitZeroDatabase;
  currentUser: User | null;
  firebaseUser: FirebaseUser | null;
  authReady: boolean;
  needsProfileSetup: boolean;
  hasAdmin: boolean;
  // Auth (Firebase Google Sign-In + Email & Password)
  signInWithGoogle: (requiredRole?: UserRole) => Promise<{
    ok: boolean;
    error?: string;
    user?: User;
    needsProfile?: boolean;
  }>;
  completeGoogleSignup: (input: {
    name: string;
    phone: string;
    role: 'customer' | 'restaurant';
    city: string;
  }) => Promise<{ ok: boolean; error?: string; user?: User }>;
  signupWithEmail: (input: {
    name: string;
    email: string;
    password: string;
    phone: string;
    role: 'customer' | 'restaurant';
    city: string;
  }) => Promise<{ ok: boolean; error?: string; user?: User }>;
  loginWithEmail: (
    email: string,
    password: string,
    requiredRole?: UserRole
  ) => Promise<{
    ok: boolean;
    error?: string;
    user?: User;
    needsProfile?: boolean;
  }>;
  resetPassword: (email: string) => Promise<{ ok: boolean; error?: string }>;
  changeAccountPassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  resendVerificationEmail: () => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  updateProfile: (
    userId: string,
    updates: Partial<
      Pick<User, 'name' | 'phone' | 'city' | 'favoriteCuisine' | 'dietaryPreference' | 'savedPaymentMethods'>
    >
  ) => void;
  // Admin Setup & Actions
  completeAdminSetup: (input: {
    adminName: string;
    adminPhone: string;
    platformName: string;
    supportEmail: string;
    supportWhatsApp: string;
    commissionPercent: number;
    defaultCity: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  updateAdminSettings: (updates: Partial<AdminSettings>) => void;
  approveRestaurant: (restaurantId: string) => void;
  suspendRestaurant: (restaurantId: string, reason: string) => void;
  unsuspendRestaurant: (restaurantId: string) => void;
  deleteRestaurant: (restaurantId: string) => { ok: boolean; error?: string };
  toggleBlockCustomer: (customerId: string) => void;
  addAnnouncement: (ann: Omit<Announcement, 'id' | 'createdAt'>) => void;
  updateAnnouncement: (id: string, updates: Partial<Announcement>) => void;
  deleteAnnouncement: (id: string) => void;
  // Restaurant Actions
  saveRestaurantProfile: (ownerId: string, data: Partial<Restaurant>) => Restaurant;
  submitRestaurantGoLive: (restaurantId: string) => void;
  upsertMenuItem: (restaurantId: string, item: Omit<MenuItem, 'id' | 'restaurantId'> & { id?: string }) => MenuItem;
  deleteMenuItem: (menuId: string) => void;
  upsertTable: (restaurantId: string, table: Omit<RestaurantTable, 'id' | 'restaurantId'> & { id?: string }) => RestaurantTable;
  deleteTable: (tableId: string) => void;
  setTableStatus: (tableId: string, status: RestaurantTable['status']) => void;
  saveWhatsAppSettings: (
    restaurantId: string,
    settings: Omit<WhatsAppSettings, 'id' | 'restaurantId' | 'messagesSentCount'>
  ) => WhatsAppSettings;
  // Booking Flow Actions
  createBooking: (
    booking: Omit<Booking, 'id' | 'createdAt' | 'updatedAt' | 'whatsappLog'>
  ) => Booking;
  resubmitBookingPayment: (
    bookingId: string,
    updates: Pick<
      Booking,
      'paymentMethod' | 'transactionId' | 'screenshotUrl' | 'geminiStatus' | 'geminiConfidence' | 'geminiChecks' | 'status'
    >
  ) => void;
  approveBookingPayment: (bookingId: string) => void;
  rejectBookingPayment: (bookingId: string, reason: string) => void;
  respondTMinus3h: (bookingId: string, response: 'YES' | 'NO') => { refundAmount: number };
  confirmCustomerArrival: (bookingId: string) => void;
  addItemsToBooking: (bookingId: string, newItems: BookingItem[]) => void;
  completeBookingBill: (bookingId: string, finalMethod: FinalPaymentMethod) => void;
  cancelBookingByCustomer: (bookingId: string, reason?: string) => { refundAmount: number };
  updateBookingStatusByRestaurant: (bookingId: string, status: BookingStatus) => void;
  // Reviews, Favorites, Notifications
  addReview: (input: {
    bookingId: string;
    customerId: string;
    restaurantId: string;
    rating: number;
    comment: string;
  }) => void;
  replyReview: (reviewId: string, reply: string) => void;
  toggleFavoriteRestaurant: (userId: string, restaurantId: string) => void;
  toggleFavoriteDish: (userId: string, dishId: string) => void;
  markAllNotificationsRead: (userId: string) => void;
  sendCustomerOfferNotification: (restaurantId: string, customerId: string, offerText: string) => void;
  sendContactSupportMessage: (userId: string | null, subject: string, message: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<WaitZeroDatabase>(EMPTY_DB);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileChecked, setProfileChecked] = useState(false);

  const hasAdmin = Boolean(db.adminSettings.setupComplete);
  const needsProfileSetup = Boolean(firebaseUser && profileChecked && !currentUser);

  const createNotifObj = (
    userId: string,
    senderId: string,
    type: AppNotification['type'],
    title: string,
    message: string
  ): AppNotification => ({
    id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    userId,
    senderId,
    type,
    title,
    message,
    time: new Date().toISOString(),
    isRead: false,
  });

  const persistNotification = useCallback(async (notif: AppNotification) => {
    const path = `notifications/${notif.id}`;
    try {
      await setDoc(
        doc(firestoreDb, 'notifications', notif.id),
        stripUndefined({
          ...notif,
          senderId: notif.senderId || auth.currentUser?.uid || notif.userId,
          createdAt: serverTimestamp(),
        })
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }, []);

  const persistAuditLog = useCallback(async (adminName: string, action: string, details: string) => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    const id = `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const entry: AuditLog = {
      id,
      time: new Date().toISOString(),
      adminId: uid,
      adminName,
      action,
      details,
    };
    setDb((prev) => ({ ...prev, auditLogs: [entry, ...prev.auditLogs] }));
    try {
      await setDoc(doc(firestoreDb, 'auditLogs', id), {
        ...entry,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `auditLogs/${id}`);
    }
  }, []);

  // 1. Auth state listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setCurrentUser(null);
        setProfileChecked(true);
        setDb((prev) => ({
          ...prev,
          bookings: [],
          notifications: [],
          favorites: [],
          whatsappSettings: [],
          auditLogs: [],
          users: [],
        }));
      } else {
        setProfileChecked(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // 2. Public storefront initial load (bounded, zero PII)
  useEffect(() => {
    let active = true;
    const loadPublicData = async () => {
      try {
        const cfgSnap = await getDoc(doc(firestoreDb, 'platformConfig', 'settings'));
        if (active && cfgSnap.exists()) {
          const data = cfgSnap.data() as Record<string, unknown>;
          setDb((prev) => ({
            ...prev,
            adminSettings: {
              ...EMPTY_ADMIN_SETTINGS,
              platformName: String(data.platformName || 'WaitZero'),
              supportEmail: String(data.supportEmail || ''),
              supportWhatsApp: String(data.supportWhatsApp || ''),
              commissionPercent: Number(data.commissionPercent ?? 5),
              freePrice: Number(data.freePrice ?? 0),
              proPrice: Number(data.proPrice ?? 4999),
              proStatus: (data.proStatus as AdminSettings['proStatus']) || 'Coming Soon',
              defaultCity: String(data.defaultCity || 'Islamabad'),
              setupComplete: Boolean(data.setupComplete),
            },
          }));
        }
      } catch (error) {
        console.error('Failed loading platformConfig:', error);
      }

      try {
        const restQ = query(
          collection(firestoreDb, 'restaurants'),
          where('status', '==', 'Approved'),
          where('isLive', '==', true),
          limit(60)
        );
        const restSnap = await getDocs(restQ);
        const rests = restSnap.docs.map((d) => mapRestaurantDoc(d.id, d.data()));

        const menuAll: MenuItem[] = [];
        const tableAll: RestaurantTable[] = [];
        const slotAll: TableSlot[] = [];

        await Promise.all(
          rests.map(async (r) => {
            const [mSnap, tSnap, sSnap] = await Promise.all([
              getDocs(query(collection(firestoreDb, 'restaurants', r.id, 'menuItems'), limit(80))),
              getDocs(query(collection(firestoreDb, 'restaurants', r.id, 'tables'), limit(50))),
              getDocs(
                query(
                  collection(firestoreDb, 'restaurants', r.id, 'tableSlots'),
                  where('isActive', '==', true),
                  limit(80)
                )
              ),
            ]);
            mSnap.forEach((d) => {
              const dt = d.data();
              menuAll.push({
                id: d.id,
                restaurantId: r.id,
                name: String(dt.name || ''),
                pricePKR: Number(dt.pricePKR || 0),
                category: dt.category,
                isVeg: Boolean(dt.isVeg),
                isAvailable: Boolean(dt.isAvailable),
                description: String(dt.description || ''),
              });
            });
            tSnap.forEach((d) => {
              const dt = d.data();
              tableAll.push({
                id: d.id,
                restaurantId: r.id,
                tableNumber: String(dt.tableNumber || ''),
                seats: Number(dt.seats || 4) as 2 | 4 | 6 | 8,
                location: dt.location,
                status: dt.status,
                lastBookingId: dt.lastBookingId ? String(dt.lastBookingId) : undefined,
              });
            });
            sSnap.forEach((d) => {
              const dt = d.data();
              slotAll.push({
                id: d.id,
                restaurantId: r.id,
                tableId: String(dt.tableId || ''),
                bookingId: String(dt.bookingId || ''),
                customerId: String(dt.customerId || ''),
                date: String(dt.date || ''),
                time: String(dt.time || ''),
                isActive: Boolean(dt.isActive),
              });
            });
          })
        );

        const [revSnap, annSnap] = await Promise.all([
          getDocs(query(collection(firestoreDb, 'reviews'), limit(60))),
          getDocs(
            query(
              collection(firestoreDb, 'announcements'),
              where('isActive', '==', true),
              limit(20)
            )
          ),
        ]);

        const reviews: Review[] = revSnap.docs.map((d) => {
          const dt = d.data();
          return {
            id: d.id,
            bookingId: String(dt.bookingId || ''),
            customerId: String(dt.customerId || ''),
            customerName: String(dt.customerName || 'Customer'),
            restaurantId: String(dt.restaurantId || ''),
            restaurantOwnerId: dt.restaurantOwnerId ? String(dt.restaurantOwnerId) : undefined,
            rating: Number(dt.rating || 5),
            comment: String(dt.comment || ''),
            reply: dt.reply ? String(dt.reply) : undefined,
            repliedAt: dt.repliedAt ? String(dt.repliedAt) : undefined,
            createdAt: toIsoString(dt.createdAt),
          };
        });

        const announcements: Announcement[] = annSnap.docs.map((d) => {
          const dt = d.data();
          return {
            id: d.id,
            title: String(dt.title || ''),
            message: String(dt.message || ''),
            showOn: dt.showOn,
            startDate: String(dt.startDate || ''),
            endDate: String(dt.endDate || ''),
            isActive: Boolean(dt.isActive),
            createdAt: toIsoString(dt.createdAt),
          };
        });

        if (!active) return;
        setDb((prev) => ({
          ...prev,
          restaurants: [
            ...rests,
            ...prev.restaurants.filter((r) => !rests.some((nr) => nr.id === r.id)),
          ],
          menus: [
            ...menuAll,
            ...prev.menus.filter((m) => !rests.some((nr) => nr.id === m.restaurantId)),
          ],
          tables: [
            ...tableAll,
            ...prev.tables.filter((t) => !rests.some((nr) => nr.id === t.restaurantId)),
          ],
          tableSlots: slotAll,
          reviews,
          announcements,
        }));
      } catch (error) {
        console.error('Public Firestore load error:', error);
      }
    };

    void loadPublicData();
    return () => {
      active = false;
    };
  }, []);

  // 3. Authenticated user profile + favorites + notifications live listeners
  const uid = firebaseUser?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;

    const userRef = doc(firestoreDb, 'users', uid);
    const unsubUser = onSnapshot(
      userRef,
      (snap) => {
        if (snap.exists()) {
          const u = mapUserDoc(snap.id, snap.data());
          setCurrentUser(u);
          setDb((prev) => ({
            ...prev,
            users: [u, ...prev.users.filter((x) => x.id !== u.id)],
          }));
        } else {
          setCurrentUser(null);
        }
        setProfileChecked(true);
      },
      (error) => handleFirestoreError(error, OperationType.GET, `users/${uid}`)
    );

    const favRef = doc(firestoreDb, 'favorites', uid);
    const unsubFav = onSnapshot(
      favRef,
      (snap) => {
        if (snap.exists()) {
          const dt = snap.data();
          const fav: UserFavorites = {
            userId: uid,
            restaurantIds: Array.isArray(dt.restaurantIds) ? dt.restaurantIds.map(String) : [],
            dishIds: Array.isArray(dt.dishIds) ? dt.dishIds.map(String) : [],
          };
          setDb((prev) => ({
            ...prev,
            favorites: [fav, ...prev.favorites.filter((f) => f.userId !== uid)],
          }));
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, `favorites/${uid}`)
    );

    const notifQ = query(
      collection(firestoreDb, 'notifications'),
      where('userId', '==', uid),
      limit(50)
    );
    const unsubNotif = onSnapshot(
      notifQ,
      (snap) => {
        const list: AppNotification[] = snap.docs
          .map((d) => {
            const dt = d.data();
            return {
              id: d.id,
              userId: String(dt.userId || ''),
              senderId: dt.senderId ? String(dt.senderId) : undefined,
              type: dt.type,
              title: String(dt.title || ''),
              message: String(dt.message || ''),
              time: String(dt.time || toIsoString(dt.createdAt)),
              isRead: Boolean(dt.isRead),
            };
          })
          .sort((a, b) => b.time.localeCompare(a.time));
        setDb((prev) => ({ ...prev, notifications: list }));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'notifications')
    );

    return () => {
      unsubUser();
      unsubFav();
      unsubNotif();
    };
  }, [authReady, uid]);

  // 4. Role-scoped bookings & dashboard listeners
  const activeRole = currentUser?.role;
  useEffect(() => {
    if (!authReady || !uid || !activeRole) return;

    const unsubs: Array<() => void> = [];

    if (activeRole === 'customer') {
      const bq = query(
        collection(firestoreDb, 'bookings'),
        where('customerId', '==', uid),
        limit(50)
      );
      unsubs.push(
        onSnapshot(
          bq,
          (snap) => {
            const bks = snap.docs
              .map((d) => mapBookingDoc(d.id, d.data()))
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            setDb((prev) => ({ ...prev, bookings: bks }));
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'bookings')
        )
      );
    }

    if (activeRole === 'restaurant') {
      const rq = query(
        collection(firestoreDb, 'restaurants'),
        where('ownerId', '==', uid),
        limit(5)
      );
      unsubs.push(
        onSnapshot(
          rq,
          async (snap) => {
            const owned = snap.docs.map((d) => mapRestaurantDoc(d.id, d.data()));
            if (owned.length > 0) {
              const r = owned[0];
              try {
                const [mSnap, tSnap, wSnap] = await Promise.all([
                  getDocs(query(collection(firestoreDb, 'restaurants', r.id, 'menuItems'), limit(100))),
                  getDocs(query(collection(firestoreDb, 'restaurants', r.id, 'tables'), limit(50))),
                  getDocs(query(collection(firestoreDb, 'restaurants', r.id, 'whatsappSettings'), limit(5))),
                ]);
                const rMenus: MenuItem[] = mSnap.docs.map((d) => {
                  const dt = d.data();
                  return {
                    id: d.id,
                    restaurantId: r.id,
                    name: String(dt.name || ''),
                    pricePKR: Number(dt.pricePKR || 0),
                    category: dt.category,
                    isVeg: Boolean(dt.isVeg),
                    isAvailable: Boolean(dt.isAvailable),
                    description: String(dt.description || ''),
                  };
                });
                const rTables: RestaurantTable[] = tSnap.docs.map((d) => {
                  const dt = d.data();
                  return {
                    id: d.id,
                    restaurantId: r.id,
                    tableNumber: String(dt.tableNumber || ''),
                    seats: Number(dt.seats || 4) as 2 | 4 | 6 | 8,
                    location: dt.location,
                    status: dt.status,
                    lastBookingId: dt.lastBookingId ? String(dt.lastBookingId) : undefined,
                  };
                });
                const rWa: WhatsAppSettings[] = wSnap.docs.map((d) => {
                  const dt = d.data();
                  return {
                    id: d.id,
                    restaurantId: r.id,
                    provider: dt.provider,
                    phoneNumberId: String(dt.phoneNumberId || ''),
                    wabaId: String(dt.wabaId || ''),
                    accessToken: String(dt.accessToken || ''),
                    businessPhone: String(dt.businessPhone || ''),
                    templates: dt.templates || DEFAULT_WHATSAPP_TEMPLATES,
                    isConnected: Boolean(dt.isConnected),
                    connectionError: dt.connectionError ? String(dt.connectionError) : undefined,
                    lastTestedAt: dt.lastTestedAt ? String(dt.lastTestedAt) : undefined,
                    messagesSentCount: Number(dt.messagesSentCount || 0),
                    lastMessageSentAt: dt.lastMessageSentAt ? String(dt.lastMessageSentAt) : undefined,
                  };
                });
                setDb((prev) => ({
                  ...prev,
                  restaurants: [
                    ...owned,
                    ...prev.restaurants.filter((x) => x.ownerId !== uid),
                  ],
                  menus: [
                    ...rMenus,
                    ...prev.menus.filter((m) => m.restaurantId !== r.id),
                  ],
                  tables: [
                    ...rTables,
                    ...prev.tables.filter((t) => t.restaurantId !== r.id),
                  ],
                  whatsappSettings: [
                    ...rWa,
                    ...prev.whatsappSettings.filter((w) => w.restaurantId !== r.id),
                  ],
                }));
              } catch (err) {
                handleFirestoreError(err, OperationType.LIST, `restaurants/${r.id}`);
              }
            }
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'restaurants')
        )
      );

      const bq = query(
        collection(firestoreDb, 'bookings'),
        where('restaurantOwnerId', '==', uid),
        limit(80)
      );
      unsubs.push(
        onSnapshot(
          bq,
          (snap) => {
            const bks = snap.docs
              .map((d) => mapBookingDoc(d.id, d.data()))
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            setDb((prev) => ({ ...prev, bookings: bks }));
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'bookings')
        )
      );
    }

    if (activeRole === 'admin') {
      const loadAdminData = async () => {
        try {
          const [uSnap, rSnap, bSnap, aSnap, lSnap] = await Promise.all([
            getDocs(query(collection(firestoreDb, 'users'), limit(100))),
            getDocs(query(collection(firestoreDb, 'restaurants'), limit(100))),
            getDocs(query(collection(firestoreDb, 'bookings'), limit(100))),
            getDocs(query(collection(firestoreDb, 'announcements'), limit(50))),
            getDocs(query(collection(firestoreDb, 'auditLogs'), limit(80))),
          ]);

          const users = uSnap.docs.map((d) => mapUserDoc(d.id, d.data()));
          const rests = rSnap.docs.map((d) => mapRestaurantDoc(d.id, d.data()));
          const bks = bSnap.docs
            .map((d) => mapBookingDoc(d.id, d.data()))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          const anns: Announcement[] = aSnap.docs.map((d) => {
            const dt = d.data();
            return {
              id: d.id,
              title: String(dt.title || ''),
              message: String(dt.message || ''),
              showOn: dt.showOn,
              startDate: String(dt.startDate || ''),
              endDate: String(dt.endDate || ''),
              isActive: Boolean(dt.isActive),
              createdAt: toIsoString(dt.createdAt),
            };
          });
          const logs: AuditLog[] = lSnap.docs
            .map((d) => {
              const dt = d.data();
              return {
                id: d.id,
                time: String(dt.time || toIsoString(dt.createdAt)),
                adminId: dt.adminId ? String(dt.adminId) : undefined,
                adminName: String(dt.adminName || 'Admin'),
                action: String(dt.action || ''),
                details: String(dt.details || ''),
              };
            })
            .sort((a, b) => b.time.localeCompare(a.time));

          const waAll: WhatsAppSettings[] = [];
          await Promise.all(
            rests.slice(0, 30).map(async (r) => {
              const ws = await getDocs(
                query(collection(firestoreDb, 'restaurants', r.id, 'whatsappSettings'), limit(2))
              );
              ws.forEach((d) => {
                const dt = d.data();
                waAll.push({
                  id: d.id,
                  restaurantId: r.id,
                  provider: dt.provider,
                  phoneNumberId: String(dt.phoneNumberId || ''),
                  wabaId: String(dt.wabaId || ''),
                  accessToken: String(dt.accessToken || ''),
                  businessPhone: String(dt.businessPhone || ''),
                  templates: dt.templates || DEFAULT_WHATSAPP_TEMPLATES,
                  isConnected: Boolean(dt.isConnected),
                  connectionError: dt.connectionError ? String(dt.connectionError) : undefined,
                  lastTestedAt: dt.lastTestedAt ? String(dt.lastTestedAt) : undefined,
                  messagesSentCount: Number(dt.messagesSentCount || 0),
                  lastMessageSentAt: dt.lastMessageSentAt ? String(dt.lastMessageSentAt) : undefined,
                });
              });
            })
          );

          setDb((prev) => ({
            ...prev,
            users,
            restaurants: rests,
            bookings: bks,
            announcements: anns,
            auditLogs: logs,
            whatsappSettings: waAll,
          }));
        } catch (error) {
          handleFirestoreError(error, OperationType.LIST, 'admin-dashboard');
        }
      };
      void loadAdminData();
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, uid, activeRole]);

  const mapFirebaseAuthError = (error: unknown, fallback: string): string => {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      return `Domain "${host}" is not authorized in Firebase Authentication. Add "${host}" under Firebase Console -> Authentication -> Settings -> Authorized domains.`;
    }
    if (code === 'auth/operation-not-allowed') {
      return 'Email/Password sign-in is not enabled in Firebase Console yet. Open Firebase Console -> Authentication -> Sign-in method -> Email/Password and enable it.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'An account with this email already exists. Please login or use Forgot Password.';
    }
    if (code === 'auth/invalid-email') {
      return 'Please enter a valid email address.';
    }
    if (code === 'auth/weak-password') {
      return 'Password is too weak. Use at least 8 characters including a number.';
    }
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      return 'Invalid email or password. Please check your credentials and try again.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Too many attempts. Please wait a minute and try again.';
    }
    if (code === 'auth/user-disabled') {
      return 'This account has been disabled.';
    }
    if (code === 'auth/requires-recent-login') {
      return 'For security, please log out and sign in again before changing your password.';
    }
    if (code === 'auth/popup-blocked') {
      return 'Google Sign-In popup was blocked by your browser. Please allow popups and try again.';
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'Google Sign-In popup was closed before completing sign-in.';
    }
    if (code === 'auth/network-request-failed') {
      return 'Network error. Please check your internet connection and try again.';
    }
    return error instanceof Error ? error.message : fallback;
  };

  // Auth Methods
  const signInWithGoogle: StoreContextValue['signInWithGoogle'] = useCallback(
    async (requiredRole) => {
      try {
        const result = await signInWithPopup(auth, googleProvider);
        const fbUser = result.user;
        const userSnap = await getDoc(doc(firestoreDb, 'users', fbUser.uid));
        if (!userSnap.exists()) {
          return { ok: true, needsProfile: true };
        }
        const user = mapUserDoc(userSnap.id, userSnap.data());
        if (user.isBlocked) {
          await signOut(auth);
          return { ok: false, error: 'Your account is blocked. Contact support.' };
        }
        if (requiredRole && user.role !== requiredRole) {
          return {
            ok: false,
            error: `This portal requires a ${requiredRole} account (signed in as ${user.role}).`,
          };
        }
        setCurrentUser(user);
        return { ok: true, user, needsProfile: false };
      } catch (error: unknown) {
        return { ok: false, error: mapFirebaseAuthError(error, 'Google sign-in failed.') };
      }
    },
    []
  );

  const completeGoogleSignup: StoreContextValue['completeGoogleSignup'] = useCallback(
    async ({ name, phone, role, city }) => {
      const fbUser = auth.currentUser;
      if (!fbUser) {
        return { ok: false, error: 'Please sign in first.' };
      }
      const userId = fbUser.uid;
      const newUser: User = {
        id: userId,
        name: name.trim(),
        phone: formatPakPhone(phone),
        email: (fbUser.email || '').toLowerCase(),
        role,
        city,
        plan: 'Free',
        loyaltyPoints: 0,
        favoriteCuisine: 'Desi',
        dietaryPreference: 'None',
        savedPaymentMethods: [],
        createdAt: new Date().toISOString(),
        isBlocked: false,
      };
      try {
        await setDoc(doc(firestoreDb, 'users', userId), {
          id: newUser.id,
          name: newUser.name,
          phone: newUser.phone,
          email: newUser.email,
          role: newUser.role,
          city: newUser.city,
          plan: newUser.plan,
          loyaltyPoints: 0,
          favoriteCuisine: 'Desi',
          dietaryPreference: 'None',
          savedPaymentMethods: [],
          isBlocked: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const welcome = createNotifObj(
          userId,
          userId,
          'system',
          'Welcome to WaitZero!',
          role === 'restaurant'
            ? 'Complete your 6-step restaurant onboarding checklist to go live.'
            : 'Browse live restaurants and pre-order your table with zero wait.'
        );
        void persistNotification(welcome);
        setCurrentUser(newUser);
        return { ok: true, user: newUser };
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `users/${userId}`);
      }
    },
    [persistNotification]
  );

  const signupWithEmail: StoreContextValue['signupWithEmail'] = useCallback(
    async ({ name, email, password, phone, role, city }) => {
      try {
        const cleanEmail = email.trim().toLowerCase();
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        const fbUser = cred.user;
        await updateFirebaseAuthProfile(fbUser, { displayName: name.trim() }).catch(() => undefined);
        void sendEmailVerification(fbUser).catch(() => undefined);

        const newUser: User = {
          id: fbUser.uid,
          name: name.trim(),
          phone: formatPakPhone(phone),
          email: cleanEmail,
          role,
          city,
          plan: 'Free',
          loyaltyPoints: 0,
          favoriteCuisine: 'Desi',
          dietaryPreference: 'None',
          savedPaymentMethods: [],
          createdAt: new Date().toISOString(),
          isBlocked: false,
        };

        await setDoc(doc(firestoreDb, 'users', fbUser.uid), {
          id: newUser.id,
          name: newUser.name,
          phone: newUser.phone,
          email: newUser.email,
          role: newUser.role,
          city: newUser.city,
          plan: newUser.plan,
          loyaltyPoints: 0,
          favoriteCuisine: 'Desi',
          dietaryPreference: 'None',
          savedPaymentMethods: [],
          isBlocked: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const welcome = createNotifObj(
          fbUser.uid,
          fbUser.uid,
          'system',
          'Welcome to WaitZero!',
          role === 'restaurant'
            ? 'Complete your 6-step restaurant onboarding checklist to go live.'
            : 'Browse live restaurants and pre-order your table with zero wait.'
        );
        void persistNotification(welcome);
        setCurrentUser(newUser);
        return { ok: true, user: newUser };
      } catch (error: unknown) {
        return {
          ok: false,
          error: mapFirebaseAuthError(error, 'Could not create your account.'),
        };
      }
    },
    [persistNotification]
  );

  const loginWithEmail: StoreContextValue['loginWithEmail'] = useCallback(
    async (email, password, requiredRole) => {
      try {
        const cred = await signInWithEmailAndPassword(
          auth,
          email.trim().toLowerCase(),
          password
        );
        const fbUser = cred.user;
        const userSnap = await getDoc(doc(firestoreDb, 'users', fbUser.uid));
        if (!userSnap.exists()) {
          return { ok: true, needsProfile: true };
        }
        const user = mapUserDoc(userSnap.id, userSnap.data());
        if (user.isBlocked) {
          await signOut(auth);
          return { ok: false, error: 'Your account is blocked. Contact support.' };
        }
        if (requiredRole && user.role !== requiredRole) {
          return {
            ok: false,
            error: `This portal requires a ${requiredRole} account (signed in as ${user.role}).`,
          };
        }
        setCurrentUser(user);
        return { ok: true, user, needsProfile: false };
      } catch (error: unknown) {
        return { ok: false, error: mapFirebaseAuthError(error, 'Email sign-in failed.') };
      }
    },
    []
  );

  const resetPassword: StoreContextValue['resetPassword'] = useCallback(async (email) => {
    try {
      await sendPasswordResetEmail(auth, email.trim().toLowerCase());
      return { ok: true };
    } catch (error: unknown) {
      return { ok: false, error: mapFirebaseAuthError(error, 'Could not send reset email.') };
    }
  }, []);

  const changeAccountPassword: StoreContextValue['changeAccountPassword'] = useCallback(
    async (currentPassword, newPassword) => {
      const fbUser = auth.currentUser;
      if (!fbUser || !fbUser.email) {
        return { ok: false, error: 'You must be signed in to change your password.' };
      }
      const usesPassword = fbUser.providerData.some((p) => p.providerId === 'password');
      if (!usesPassword) {
        return {
          ok: false,
          error: 'This account uses Google Sign-In. Manage your password in your Google Account.',
        };
      }
      try {
        const credential = EmailAuthProvider.credential(fbUser.email, currentPassword);
        await reauthenticateWithCredential(fbUser, credential);
        await updatePassword(fbUser, newPassword);
        return { ok: true };
      } catch (error: unknown) {
        return {
          ok: false,
          error: mapFirebaseAuthError(error, 'Could not update your password.'),
        };
      }
    },
    []
  );

  const resendVerificationEmail: StoreContextValue['resendVerificationEmail'] = useCallback(async () => {
    const fbUser = auth.currentUser;
    if (!fbUser) {
      return { ok: false, error: 'Please sign in first.' };
    }
    try {
      await sendEmailVerification(fbUser);
      return { ok: true };
    } catch (error: unknown) {
      return {
        ok: false,
        error: mapFirebaseAuthError(error, 'Could not send verification email.'),
      };
    }
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    setCurrentUser(null);
  }, []);

  const updateProfile: StoreContextValue['updateProfile'] = useCallback((userId, updates) => {
    setDb((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === userId ? { ...u, ...updates } : u)),
    }));
    setCurrentUser((prev) => (prev && prev.id === userId ? { ...prev, ...updates } : prev));
    void updateDoc(doc(firestoreDb, 'users', userId), {
      ...stripUndefined(updates as Record<string, unknown>),
      updatedAt: serverTimestamp(),
    }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`));
  }, []);

  // Admin Setup & Controls
  const completeAdminSetup: StoreContextValue['completeAdminSetup'] = useCallback(
    async (input) => {
      let fbUser = auth.currentUser;
      if (!fbUser) {
        const res = await signInWithPopup(auth, googleProvider);
        fbUser = res.user;
      }
      const admUid = fbUser.uid;
      const email = (fbUser.email || '').toLowerCase();
      try {
        const batch = writeBatch(firestoreDb);
        batch.set(doc(firestoreDb, 'admins', admUid), {
          uid: admUid,
          email,
          name: input.adminName.trim(),
          createdAt: serverTimestamp(),
        });
        batch.set(doc(firestoreDb, 'users', admUid), {
          id: admUid,
          name: input.adminName.trim(),
          phone: formatPakPhone(input.adminPhone),
          email,
          role: 'admin',
          city: input.defaultCity,
          plan: 'Pro',
          loyaltyPoints: 0,
          isBlocked: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const nextSettings: AdminSettings = {
          platformName: input.platformName.trim() || 'WaitZero',
          supportEmail: input.supportEmail.trim(),
          supportWhatsApp: formatPakPhone(input.supportWhatsApp),
          commissionPercent: input.commissionPercent,
          freePrice: 0,
          proPrice: 4999,
          proStatus: 'Coming Soon',
          defaultCity: input.defaultCity,
          setupComplete: true,
        };
        batch.set(doc(firestoreDb, 'platformConfig', 'settings'), {
          ...nextSettings,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        setDb((prev) => ({ ...prev, adminSettings: nextSettings }));
        void persistAuditLog(
          input.adminName.trim(),
          'Completed Platform Setup',
          `Support email set to ${input.supportEmail.trim()}`
        );
        return { ok: true };
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'platformConfig/settings');
      }
    },
    [persistAuditLog]
  );

  const updateAdminSettings: StoreContextValue['updateAdminSettings'] = useCallback(
    (updates) => {
      const adminName = currentUser?.name || 'Admin';
      const nextSettings: AdminSettings = {
        ...db.adminSettings,
        ...updates,
        setupComplete: true,
      };
      setDb((prev) => ({ ...prev, adminSettings: nextSettings }));
      void setDoc(doc(firestoreDb, 'platformConfig', 'settings'), {
        ...nextSettings,
        updatedAt: serverTimestamp(),
      }).catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, 'platformConfig/settings')
      );
      void persistAuditLog(adminName, 'Updated Platform Settings', 'Saved configuration changes');
    },
    [currentUser?.name, db.adminSettings, persistAuditLog]
  );

  const approveRestaurant = useCallback(
    (restaurantId: string) => {
      const adminName = currentUser?.name || 'Admin';
      const rest = db.restaurants.find((r) => r.id === restaurantId);
      if (!rest) return;
      setDb((prev) => ({
        ...prev,
        restaurants: prev.restaurants.map((r) =>
          r.id === restaurantId
            ? { ...r, status: 'Approved', isLive: true, suspendReason: undefined }
            : r
        ),
      }));
      void updateDoc(doc(firestoreDb, 'restaurants', restaurantId), {
        status: 'Approved',
        isLive: true,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `restaurants/${restaurantId}`));
      void persistNotification(
        createNotifObj(
          rest.ownerId,
          auth.currentUser?.uid || rest.ownerId,
          'system',
          'Restaurant Approved & Live!',
          `${rest.name} is now live on WaitZero. Customers can browse your menu and book tables.`
        )
      );
      void persistAuditLog(adminName, `Approved ${rest.name}`, `Set ${rest.name} to Live.`);
    },
    [currentUser?.name, db.restaurants, persistAuditLog, persistNotification]
  );

  const suspendRestaurant = useCallback(
    (restaurantId: string, reason: string) => {
      const adminName = currentUser?.name || 'Admin';
      const rest = db.restaurants.find((r) => r.id === restaurantId);
      if (!rest) return;
      setDb((prev) => ({
        ...prev,
        restaurants: prev.restaurants.map((r) =>
          r.id === restaurantId
            ? { ...r, status: 'Suspended', isLive: false, suspendReason: reason }
            : r
        ),
      }));
      void updateDoc(doc(firestoreDb, 'restaurants', restaurantId), {
        status: 'Suspended',
        isLive: false,
        suspendReason: reason,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `restaurants/${restaurantId}`));
      void persistNotification(
        createNotifObj(
          rest.ownerId,
          auth.currentUser?.uid || rest.ownerId,
          'system',
          'Restaurant Suspended',
          `${rest.name} was suspended by Admin. Reason: ${reason}`
        )
      );
      void persistAuditLog(adminName, `Suspended ${rest.name}`, `Reason: ${reason}`);
    },
    [currentUser?.name, db.restaurants, persistAuditLog, persistNotification]
  );

  const unsuspendRestaurant = useCallback(
    (restaurantId: string) => {
      const adminName = currentUser?.name || 'Admin';
      const rest = db.restaurants.find((r) => r.id === restaurantId);
      if (!rest) return;
      setDb((prev) => ({
        ...prev,
        restaurants: prev.restaurants.map((r) =>
          r.id === restaurantId
            ? { ...r, status: 'Approved', isLive: true, suspendReason: undefined }
            : r
        ),
      }));
      void updateDoc(doc(firestoreDb, 'restaurants', restaurantId), {
        status: 'Approved',
        isLive: true,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `restaurants/${restaurantId}`));
      void persistAuditLog(adminName, `Unsuspended ${rest.name}`, `${rest.name} restored to Live.`);
    },
    [currentUser?.name, db.restaurants, persistAuditLog]
  );

  const deleteRestaurant: StoreContextValue['deleteRestaurant'] = useCallback(
    (restaurantId) => {
      const hasActive = db.bookings.some(
        (b) =>
          b.restaurantId === restaurantId &&
          ['Ordered', 'PaymentVerified', 'Confirmed', 'Preparing', 'Served'].includes(b.status)
      );
      if (hasActive) {
        return {
          ok: false,
          error: 'Cannot delete restaurant with active bookings. Suspend it instead.',
        };
      }
      const adminName = currentUser?.name || 'Admin';
      const rest = db.restaurants.find((r) => r.id === restaurantId);
      setDb((prev) => ({
        ...prev,
        restaurants: prev.restaurants.filter((r) => r.id !== restaurantId),
        menus: prev.menus.filter((m) => m.restaurantId !== restaurantId),
        tables: prev.tables.filter((t) => t.restaurantId !== restaurantId),
      }));
      void deleteDoc(doc(firestoreDb, 'restaurants', restaurantId)).catch((err) =>
        handleFirestoreError(err, OperationType.DELETE, `restaurants/${restaurantId}`)
      );
      void persistAuditLog(
        adminName,
        `Deleted Restaurant ${rest?.name || restaurantId}`,
        'Removed restaurant with no active bookings.'
      );
      return { ok: true };
    },
    [db.bookings, db.restaurants, currentUser?.name, persistAuditLog]
  );

  const toggleBlockCustomer = useCallback(
    (customerId: string) => {
      const adminName = currentUser?.name || 'Admin';
      const target = db.users.find((u) => u.id === customerId);
      if (!target) return;
      const nextBlocked = !target.isBlocked;
      setDb((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === customerId ? { ...u, isBlocked: nextBlocked } : u)),
      }));
      void updateDoc(doc(firestoreDb, 'users', customerId), {
        isBlocked: nextBlocked,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `users/${customerId}`));
      void persistAuditLog(
        adminName,
        `${nextBlocked ? 'Blocked' : 'Unblocked'} Customer ${target.name}`,
        `Customer email: ${target.email}`
      );
    },
    [currentUser?.name, db.users, persistAuditLog]
  );

  const addAnnouncement: StoreContextValue['addAnnouncement'] = useCallback(
    (ann) => {
      const adminName = currentUser?.name || 'Admin';
      const id = `ann_${Date.now()}`;
      const newAnn: Announcement = {
        ...ann,
        id,
        createdAt: new Date().toISOString(),
      };
      setDb((prev) => ({ ...prev, announcements: [newAnn, ...prev.announcements] }));
      void setDoc(doc(firestoreDb, 'announcements', id), {
        ...newAnn,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, `announcements/${id}`));
      void persistAuditLog(adminName, 'Published Announcement', ann.title);
    },
    [currentUser?.name, persistAuditLog]
  );

  const updateAnnouncement: StoreContextValue['updateAnnouncement'] = useCallback((id, updates) => {
    setDb((prev) => ({
      ...prev,
      announcements: prev.announcements.map((a) => (a.id === id ? { ...a, ...updates } : a)),
    }));
    void updateDoc(doc(firestoreDb, 'announcements', id), {
      ...stripUndefined(updates as Record<string, unknown>),
      updatedAt: serverTimestamp(),
    }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `announcements/${id}`));
  }, []);

  const deleteAnnouncement: StoreContextValue['deleteAnnouncement'] = useCallback((id) => {
    setDb((prev) => ({
      ...prev,
      announcements: prev.announcements.filter((a) => a.id !== id),
    }));
    void deleteDoc(doc(firestoreDb, 'announcements', id)).catch((err) =>
      handleFirestoreError(err, OperationType.DELETE, `announcements/${id}`)
    );
  }, []);

  // Restaurant Actions
  const saveRestaurantProfile: StoreContextValue['saveRestaurantProfile'] = useCallback(
    (ownerId, data) => {
      const existing = db.restaurants.find((r) => r.ownerId === ownerId);
      if (existing) {
        const updated: Restaurant = { ...existing, ...data };
        setDb((prev) => ({
          ...prev,
          restaurants: prev.restaurants.map((r) => (r.id === existing.id ? updated : r)),
        }));
        void (async () => {
          const safeLogo = data.logo ? await compressImageForFirestore(data.logo, 400, 80000) : undefined;
          const payload = stripUndefined({
            name: updated.name,
            address: updated.address,
            city: updated.city,
            cuisine: updated.cuisine.slice(0, 10),
            openingHours: updated.openingHours,
            openTime: updated.openTime,
            closeTime: updated.closeTime,
            phone: updated.phone,
            mapsLink: updated.mapsLink,
            placeId: updated.placeId,
            lat: updated.lat,
            lng: updated.lng,
            description: updated.description,
            logo: safeLogo || updated.logo,
            easypaisaNumber: updated.easypaisaNumber,
            jazzcashNumber: updated.jazzcashNumber,
            accountTitle: updated.accountTitle,
            updatedAt: serverTimestamp(),
          });
          await updateDoc(doc(firestoreDb, 'restaurants', existing.id), payload);
        })().catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `restaurants/${existing.id}`)
        );
        return updated;
      }

      const id = `rest_${Date.now()}`;
      const created: Restaurant = {
        id,
        ownerId,
        name: data.name || 'My Restaurant',
        address: data.address || '',
        city: data.city || 'Islamabad',
        cuisine: data.cuisine?.length ? data.cuisine.slice(0, 10) : ['Desi'],
        openingHours: data.openingHours || '12:00 - 23:00',
        openTime: data.openTime || '12:00',
        closeTime: data.closeTime || '23:00',
        phone: data.phone || '',
        mapsLink: data.mapsLink || '',
        placeId: data.placeId,
        lat: data.lat,
        lng: data.lng,
        description: data.description || '',
        logo: data.logo,
        easypaisaNumber: data.easypaisaNumber || '',
        jazzcashNumber: data.jazzcashNumber || '',
        accountTitle: data.accountTitle || '',
        status: 'Draft',
        isLive: false,
        createdAt: new Date().toISOString(),
      };
      setDb((prev) => ({ ...prev, restaurants: [...prev.restaurants, created] }));
      void (async () => {
        const safeLogo = created.logo
          ? await compressImageForFirestore(created.logo, 400, 80000)
          : undefined;
        await setDoc(
          doc(firestoreDb, 'restaurants', id),
          stripUndefined({
            ...created,
            logo: safeLogo || undefined,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      })().catch((err) => handleFirestoreError(err, OperationType.CREATE, `restaurants/${id}`));
      return created;
    },
    [db.restaurants]
  );

  const submitRestaurantGoLive = useCallback((restaurantId: string) => {
    setDb((prev) => ({
      ...prev,
      restaurants: prev.restaurants.map((r) =>
        r.id === restaurantId ? { ...r, status: 'Pending', isLive: false } : r
      ),
    }));
    void updateDoc(doc(firestoreDb, 'restaurants', restaurantId), {
      status: 'Pending',
      isLive: false,
      updatedAt: serverTimestamp(),
    }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `restaurants/${restaurantId}`));
  }, []);

  const upsertMenuItem: StoreContextValue['upsertMenuItem'] = useCallback((restaurantId, item) => {
    const id = item.id || `menu_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const record: MenuItem = { ...item, id, restaurantId };
    setDb((prev) => ({
      ...prev,
      menus: item.id
        ? prev.menus.map((m) => (m.id === id ? record : m))
        : [...prev.menus, record],
    }));
    void setDoc(doc(firestoreDb, 'restaurants', restaurantId, 'menuItems', id), {
      ...record,
      updatedAt: serverTimestamp(),
    }).catch((err) =>
      handleFirestoreError(err, OperationType.WRITE, `restaurants/${restaurantId}/menuItems/${id}`)
    );
    return record;
  }, []);

  const deleteMenuItem = useCallback(
    (menuId: string) => {
      const target = db.menus.find((m) => m.id === menuId);
      setDb((prev) => ({ ...prev, menus: prev.menus.filter((m) => m.id !== menuId) }));
      if (target) {
        void deleteDoc(
          doc(firestoreDb, 'restaurants', target.restaurantId, 'menuItems', menuId)
        ).catch((err) =>
          handleFirestoreError(
            err,
            OperationType.DELETE,
            `restaurants/${target.restaurantId}/menuItems/${menuId}`
          )
        );
      }
    },
    [db.menus]
  );

  const upsertTable: StoreContextValue['upsertTable'] = useCallback((restaurantId, table) => {
    const id = table.id || `tbl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const record: RestaurantTable = { ...table, id, restaurantId };
    setDb((prev) => ({
      ...prev,
      tables: table.id
        ? prev.tables.map((t) => (t.id === id ? record : t))
        : [...prev.tables, record],
    }));
    void setDoc(
      doc(firestoreDb, 'restaurants', restaurantId, 'tables', id),
      stripUndefined({
        ...record,
        updatedAt: serverTimestamp(),
      })
    ).catch((err) =>
      handleFirestoreError(err, OperationType.WRITE, `restaurants/${restaurantId}/tables/${id}`)
    );
    return record;
  }, []);

  const deleteTable = useCallback(
    (tableId: string) => {
      const target = db.tables.find((t) => t.id === tableId);
      setDb((prev) => ({ ...prev, tables: prev.tables.filter((t) => t.id !== tableId) }));
      if (target) {
        void deleteDoc(
          doc(firestoreDb, 'restaurants', target.restaurantId, 'tables', tableId)
        ).catch((err) =>
          handleFirestoreError(
            err,
            OperationType.DELETE,
            `restaurants/${target.restaurantId}/tables/${tableId}`
          )
        );
      }
    },
    [db.tables]
  );

  const setTableStatus = useCallback(
    (tableId: string, status: RestaurantTable['status']) => {
      const target = db.tables.find((t) => t.id === tableId);
      setDb((prev) => ({
        ...prev,
        tables: prev.tables.map((t) => (t.id === tableId ? { ...t, status } : t)),
      }));
      if (target) {
        void updateDoc(doc(firestoreDb, 'restaurants', target.restaurantId, 'tables', tableId), {
          status,
          updatedAt: serverTimestamp(),
        }).catch((err) =>
          handleFirestoreError(
            err,
            OperationType.UPDATE,
            `restaurants/${target.restaurantId}/tables/${tableId}`
          )
        );
      }
    },
    [db.tables]
  );

  const saveWhatsAppSettings: StoreContextValue['saveWhatsAppSettings'] = useCallback(
    (restaurantId, settings) => {
      const existing = db.whatsappSettings.find((w) => w.restaurantId === restaurantId);
      const id = existing?.id || `wa_${Date.now()}`;
      const record: WhatsAppSettings = {
        ...settings,
        id,
        restaurantId,
        messagesSentCount: existing?.messagesSentCount || 0,
        lastMessageSentAt: existing?.lastMessageSentAt,
      };
      setDb((prev) => ({
        ...prev,
        whatsappSettings: existing
          ? prev.whatsappSettings.map((w) => (w.id === existing.id ? record : w))
          : [...prev.whatsappSettings, record],
      }));
      void setDoc(
        doc(firestoreDb, 'restaurants', restaurantId, 'whatsappSettings', id),
        stripUndefined({
          ...record,
          updatedAt: serverTimestamp(),
        })
      ).catch((err) =>
        handleFirestoreError(
          err,
          OperationType.WRITE,
          `restaurants/${restaurantId}/whatsappSettings/${id}`
        )
      );
      return record;
    },
    [db.whatsappSettings]
  );

  // Booking Flow Actions
  const createBooking: StoreContextValue['createBooking'] = useCallback(
    (input) => {
      const id = `WZ-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
      const now = new Date().toISOString();
      const rest = db.restaurants.find((r) => r.id === input.restaurantId);
      const cust = currentUser || db.users.find((u) => u.id === input.customerId);
      const restaurantOwnerId = input.restaurantOwnerId || rest?.ownerId || '';

      const newBooking: Booking = {
        ...input,
        id,
        customerName: input.customerName || cust?.name || 'Customer',
        customerPhone: input.customerPhone || cust?.phone || '',
        restaurantOwnerId,
        whatsappLog: [],
        createdAt: now,
        updatedAt: now,
      };

      const slotId = makeSlotDocId(input.restaurantId, input.date, input.time, input.tableId);
      const slotDoc: TableSlot = {
        id: slotId,
        restaurantId: input.restaurantId,
        tableId: input.tableId,
        bookingId: id,
        customerId: input.customerId,
        date: input.date,
        time: input.time,
        isActive: true,
      };

      setDb((prev) => {
        const updatedUsers =
          input.pointsUsed > 0
            ? prev.users.map((u) =>
                u.id === input.customerId
                  ? { ...u, loyaltyPoints: Math.max(0, u.loyaltyPoints - input.pointsUsed) }
                  : u
              )
            : prev.users;
        return {
          ...prev,
          users: updatedUsers,
          bookings: [newBooking, ...prev.bookings],
          tableSlots: [...prev.tableSlots, slotDoc],
        };
      });

      if (input.pointsUsed > 0 && currentUser && currentUser.id === input.customerId) {
        const nextPoints = Math.max(0, currentUser.loyaltyPoints - input.pointsUsed);
        setCurrentUser((prev) => (prev ? { ...prev, loyaltyPoints: nextPoints } : prev));
      }

      void (async () => {
        const safeScreenshot = await compressImageForFirestore(input.screenshotUrl, 640, 120000);
        const batch = writeBatch(firestoreDb);
        batch.set(
          doc(firestoreDb, 'bookings', id),
          stripUndefined({
            ...newBooking,
            screenshotUrl: safeScreenshot,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
        batch.set(doc(firestoreDb, 'restaurants', input.restaurantId, 'tableSlots', slotId), {
          ...slotDoc,
          updatedAt: serverTimestamp(),
        });
        if (input.pointsUsed > 0 && cust) {
          batch.update(doc(firestoreDb, 'users', input.customerId), {
            loyaltyPoints: Math.max(0, cust.loyaltyPoints - input.pointsUsed),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();

        if (rest) {
          await persistNotification(
            createNotifObj(
              rest.ownerId,
              input.customerId,
              'payment',
              `New Pre-Order ${id}`,
              `${cust?.name || 'Customer'} paid Rs. ${input.advancePaid.toLocaleString()} advance via ${input.paymentMethod} (TID: ${input.transactionId}). Ready for your approval.`
            )
          );
        }
        await persistNotification(
          createNotifObj(
            input.customerId,
            input.customerId,
            'payment',
            `Booking ${id} Submitted`,
            `Your pre-order and 50% advance screenshot were sent to ${rest?.name || 'the restaurant'} for approval.`
          )
        );
      })().catch((err) => handleFirestoreError(err, OperationType.CREATE, `bookings/${id}`));

      return newBooking;
    },
    [currentUser, db.restaurants, db.users, persistNotification]
  );

  const resubmitBookingPayment: StoreContextValue['resubmitBookingPayment'] = useCallback(
    (bookingId, updates) => {
      setDb((prev) => ({
        ...prev,
        bookings: prev.bookings.map((b) =>
          b.id === bookingId
            ? { ...b, ...updates, rejectionReason: undefined, updatedAt: new Date().toISOString() }
            : b
        ),
      }));
      void (async () => {
        const safeScreenshot = await compressImageForFirestore(updates.screenshotUrl, 640, 120000);
        await updateDoc(
          doc(firestoreDb, 'bookings', bookingId),
          stripUndefined({
            ...updates,
            screenshotUrl: safeScreenshot,
            updatedAt: serverTimestamp(),
          })
        );
      })().catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`)
      );
    },
    []
  );

  const approveBookingPayment = useCallback(
    (bookingId: string) => {
      const b = db.bookings.find((x) => x.id === bookingId);
      if (!b) return;
      const rest = db.restaurants.find((r) => r.id === b.restaurantId);
      const cust = db.users.find((u) => u.id === b.customerId) || {
        id: b.customerId,
        name: b.customerName || 'Customer',
        phone: b.customerPhone || '',
        email: '',
        role: 'customer' as const,
        city: rest?.city || 'Islamabad',
        plan: 'Free' as const,
        loyaltyPoints: 0,
        createdAt: '',
        isBlocked: false,
      };
      const tbl = db.tables.find((t) => t.id === b.tableId);
      const wa = db.whatsappSettings.find((w) => w.restaurantId === b.restaurantId);
      const template = wa?.templates?.booking_confirmed || DEFAULT_WHATSAPP_TEMPLATES.booking_confirmed;
      const text = renderWhatsAppTemplate(
        template,
        buildBookingTemplateVars(b, cust, rest, tbl?.tableNumber || b.tableId)
      );
      const msgEntry: WhatsAppMessageEntry = {
        id: `msg_${Date.now()}`,
        template: 'booking_confirmed',
        senderLabel: rest?.name || 'WaitZero',
        recipientRole: 'customer',
        text,
        time: new Date().toISOString(),
        viaLabel: getWhatsAppSenderLabel(wa),
      };
      const nextLog = [...b.whatsappLog, msgEntry];

      setDb((prev) => ({
        ...prev,
        bookings: prev.bookings.map((x) =>
          x.id === bookingId
            ? { ...x, status: 'Confirmed', rejectionReason: undefined, whatsappLog: nextLog }
            : x
        ),
        tables: prev.tables.map((t) =>
          t.id === b.tableId ? { ...t, status: 'Reserved', lastBookingId: bookingId } : t
        ),
      }));

      void (async () => {
        const batch = writeBatch(firestoreDb);
        batch.update(doc(firestoreDb, 'bookings', bookingId), {
          status: 'Confirmed',
          whatsappLog: nextLog,
          updatedAt: serverTimestamp(),
        });
        if (tbl) {
          batch.update(doc(firestoreDb, 'restaurants', b.restaurantId, 'tables', b.tableId), {
            status: 'Reserved',
            lastBookingId: bookingId,
            updatedAt: serverTimestamp(),
          });
        }
        if (wa) {
          batch.update(
            doc(firestoreDb, 'restaurants', b.restaurantId, 'whatsappSettings', wa.id),
            {
              messagesSentCount: wa.messagesSentCount + 1,
              lastMessageSentAt: new Date().toISOString(),
              updatedAt: serverTimestamp(),
            }
          );
        }
        await batch.commit();
        await persistNotification(
          createNotifObj(
            b.customerId,
            auth.currentUser?.uid || b.restaurantOwnerId || b.customerId,
            'whatsapp',
            `Booking ${b.id} Confirmed via WhatsApp`,
            text
          )
        );
        if (
          wa?.isConnected &&
          wa.provider === 'Meta WhatsApp Business API' &&
          wa.phoneNumberId &&
          wa.accessToken &&
          cust.phone
        ) {
          void fetch('/api/whatsapp/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'send',
              provider: wa.provider,
              phoneNumberId: wa.phoneNumberId,
              accessToken: wa.accessToken,
              toPhone: cust.phone,
              message: text,
            }),
          }).catch(() => undefined);
        }
      })().catch((err) => handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`));
    },
    [db.bookings, db.restaurants, db.tables, db.users, db.whatsappSettings, persistNotification]
  );

  const rejectBookingPayment = useCallback(
    (bookingId: string, reason: string) => {
      const b = db.bookings.find((x) => x.id === bookingId);
      if (!b) return;
      const rest = db.restaurants.find((r) => r.id === b.restaurantId);
      const wa = db.whatsappSettings.find((w) => w.restaurantId === b.restaurantId);
      const msgText = `Assalam-o-Alaikum! Your advance payment for booking ${b.id} at ${
        rest?.name || 'Restaurant'
      } could not be approved. Reason: "${reason}". Please re-upload a clear payment screenshot in your WaitZero dashboard.`;
      const msgEntry: WhatsAppMessageEntry = {
        id: `msg_${Date.now()}`,
        template: 'custom',
        senderLabel: rest?.name || 'WaitZero',
        recipientRole: 'customer',
        text: msgText,
        time: new Date().toISOString(),
        viaLabel: getWhatsAppSenderLabel(wa),
      };
      const nextLog = [...b.whatsappLog, msgEntry];
      setDb((prev) => ({
        ...prev,
        bookings: prev.bookings.map((x) =>
          x.id === bookingId
            ? { ...x, geminiStatus: 'Failed', rejectionReason: reason, whatsappLog: nextLog }
            : x
        ),
      }));
      void updateDoc(doc(firestoreDb, 'bookings', bookingId), {
        geminiStatus: 'Failed',
        rejectionReason: reason,
        whatsappLog: nextLog,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`));
      void persistNotification(
        createNotifObj(
          b.customerId,
          auth.currentUser?.uid || b.customerId,
          'whatsapp',
          `Payment Needs Re-upload (${b.id})`,
          msgText
        )
      );
    },
    [db.bookings, db.restaurants, db.whatsappSettings, persistNotification]
  );

  const respondTMinus3h: StoreContextValue['respondTMinus3h'] = useCallback(
    (bookingId, response) => {
      const b = db.bookings.find((x) => x.id === bookingId);
      if (!b) return { refundAmount: 0 };
      const rest = db.restaurants.find((r) => r.id === b.restaurantId);
      const cust = currentUser || db.users.find((u) => u.id === b.customerId);
      const tbl = db.tables.find((t) => t.id === b.tableId);
      const wa = db.whatsappSettings.find((w) => w.restaurantId === b.restaurantId);
      const viaLabel = getWhatsAppSenderLabel(wa);
      const reminderText = renderWhatsAppTemplate(
        wa?.templates?.reminder_3h || DEFAULT_WHATSAPP_TEMPLATES.reminder_3h,
        buildBookingTemplateVars(b, cust, rest, tbl?.tableNumber || b.tableId)
      );

      if (response === 'YES') {
        const replyText = `Thank you! Your food preparation has started. See you at ${b.time}.`;
        const prepStartedAt = new Date().toISOString();
        const nextLog: WhatsAppMessageEntry[] = [
          ...b.whatsappLog,
          {
            id: `msg_${Date.now()}_rem`,
            template: 'reminder_3h',
            senderLabel: rest?.name || 'WaitZero',
            recipientRole: 'customer',
            text: reminderText,
            time: new Date().toISOString(),
            viaLabel,
          },
          {
            id: `msg_${Date.now()}_yes`,
            template: 'custom',
            senderLabel: rest?.name || 'WaitZero',
            recipientRole: 'customer',
            text: replyText,
            time: new Date().toISOString(),
            viaLabel,
          },
        ];
        setDb((prev) => ({
          ...prev,
          bookings: prev.bookings.map((x) =>
            x.id === bookingId
              ? { ...x, status: 'Preparing', prepStartedAt, whatsappLog: nextLog }
              : x
          ),
        }));
        void updateDoc(doc(firestoreDb, 'bookings', bookingId), {
          status: 'Preparing',
          prepStartedAt,
          whatsappLog: nextLog,
          updatedAt: serverTimestamp(),
        }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`));

        if (rest) {
          void persistNotification(
            createNotifObj(
              rest.ownerId,
              b.customerId,
              'reminder',
              `Customer Confirmed T-3h (${b.id})`,
              `${cust?.name || 'Customer'} confirmed arrival for ${b.time}. Order moved to Kitchen Queue.`
            )
          );
        }
        return { refundAmount: 0 };
      }

      const calc = calculateRefundForCancel(b);
      const cancelText = `Your booking has been cancelled. Refund of Rs. ${calc.refundAmount.toLocaleString()} will be sent in 2-3 working days.`;
      const nextLog: WhatsAppMessageEntry[] = [
        ...b.whatsappLog,
        {
          id: `msg_${Date.now()}_rem`,
          template: 'reminder_3h',
          senderLabel: rest?.name || 'WaitZero',
          recipientRole: 'customer',
          text: reminderText,
          time: new Date().toISOString(),
          viaLabel,
        },
        {
          id: `msg_${Date.now()}_no`,
          template: 'custom',
          senderLabel: rest?.name || 'WaitZero',
          recipientRole: 'customer',
          text: cancelText,
          time: new Date().toISOString(),
          viaLabel,
        },
      ];
      const slotId = makeSlotDocId(b.restaurantId, b.date, b.time, b.tableId);
      setDb((prev) => ({
        ...prev,
        bookings: prev.bookings.map((x) =>
          x.id === bookingId
            ? {
                ...x,
                status: 'Cancelled',
                refundAmount: calc.refundAmount,
                cancelReason: 'Cancelled at T-3h reconfirmation',
                whatsappLog: nextLog,
              }
            : x
        ),
        tables: prev.tables.map((t) =>
          t.id === b.tableId ? { ...t, status: 'Free', lastBookingId: bookingId } : t
        ),
        tableSlots: prev.tableSlots.map((s) => (s.id === slotId ? { ...s, isActive: false } : s)),
      }));
      void (async () => {
        const batch = writeBatch(firestoreDb);
        batch.update(doc(firestoreDb, 'bookings', bookingId), {
          status: 'Cancelled',
          refundAmount: calc.refundAmount,
          cancelReason: 'Cancelled at T-3h reconfirmation',
          whatsappLog: nextLog,
          updatedAt: serverTimestamp(),
        });
        if (tbl) {
          batch.update(doc(firestoreDb, 'restaurants', b.restaurantId, 'tables', b.tableId), {
            status: 'Free',
            lastBookingId: bookingId,
            updatedAt: serverTimestamp(),
          });
        }
        batch.update(doc(firestoreDb, 'restaurants', b.restaurantId, 'tableSlots', slotId), {
          isActive: false,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      })().catch((err) => handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`));
      return { refundAmount: calc.refundAmount };
    },
    [currentUser, db.bookings, db.restaurants, db.tables, db.users, db.whatsappSettings, persistNotification]
  );

  const confirmCustomerArrival = useCallback(
    (bookingId: string) => {
      const b = db.bookings.find((x) => x.id === bookingId);
      if (!b) return;
      const rest = db.restaurants.find((r) => r.id === b.restaurantId);
      const cust = currentUser || db.users.find((u) => u.id === b.customerId);
      const tbl = db.tables.find((t) => t.id === b.tableId);
      const wa = db.whatsappSettings.find((w) => w.restaurantId === b.restaurantId);
      const alertText = renderWhatsAppTemplate(
        wa?.templates?.arrived_alert || DEFAULT_WHATSAPP_TEMPLATES.arrived_alert,
        buildBookingTemplateVars(b, cust, rest, tbl?.tableNumber || b.tableId)
      );
      const arrivedAt = new Date().toISOString();
      const nextLog: WhatsAppMessageEntry[] = [
        ...b.whatsappLog,
        {
          id: `msg_${Date.now()}`,
          template: 'arrived_alert',
          senderLabel: 'WaitZero Arrival Alert',
          recipientRole: 'restaurant',
          text: alertText,
          time: arrivedAt,
          viaLabel: getWhatsAppSenderLabel(wa),
        },
      ];
      setDb((prev) => ({
        ...prev,
        bookings: prev.bookings.map((x) =>
          x.id === bookingId ? { ...x, status: 'Served', arrivedAt, whatsappLog: nextLog } : x
        ),
        tables: prev.tables.map((t) =>
          t.id === b.tableId ? { ...t, status: 'Occupied', lastBookingId: bookingId } : t
        ),
      }));
      void (async () => {
        const batch = writeBatch(firestoreDb);
        batch.update(doc(firestoreDb, 'bookings', bookingId), {
          status: 'Served',
          arrivedAt,
          whatsappLog: nextLog,
          updatedAt: serverTimestamp(),
        });
        if (tbl) {
          batch.update(doc(firestoreDb, 'restaurants', b.restaurantId, 'tables', b.tableId), {
            status: 'Occupied',
            lastBookingId: bookingId,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        if (rest) {
          await persistNotification(
            createNotifObj(
              rest.ownerId,
              b.customerId,
              'arrival',
              `Arrival Alert: Table ${tbl?.tableNumber || ''}`,
              alertText
            )
          );
        }
      })().catch((err) => handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`));
    },
    [currentUser, db.bookings, db.restaurants, db.tables, db.users, db.whatsappSettings, persistNotification]
  );

  const addItemsToBooking = useCallback(
    (bookingId: string, newItems: BookingItem[]) => {
      const b = db.bookings.find((x) => x.id === bookingId);
      if (!b) return;
      const mergedItems = [...b.items];
      for (const ni of newItems) {
        const idx = mergedItems.findIndex((m) => m.menuId === ni.menuId);
        if (idx >= 0) {
          mergedItems[idx] = { ...mergedItems[idx], qty: mergedItems[idx].qty + ni.qty };
        } else {
          mergedItems.push(ni);
        }
      }
      const subtotal = mergedItems.reduce((sum, item) => sum + item.price * item.qty, 0);
      const total = Math.max(0, subtotal - b.discountPKR);
      const remaining = Math.max(0, total - b.advancePaid);
      const rest = db.restaurants.find((r) => r.id === b.restaurantId);
      const tbl = db.tables.find((t) => t.id === b.tableId);

      setDb((prev) => ({
        ...prev,
        bookings: prev.bookings.map((x) =>
          x.id === bookingId ? { ...x, items: mergedItems, subtotal, total, remaining } : x
        ),
      }));
      void updateDoc(doc(firestoreDb, 'bookings', bookingId), {
        items: mergedItems,
        subtotal,
        total,
        remaining,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`));
      if (rest) {
        void persistNotification(
          createNotifObj(
            rest.ownerId,
            b.customerId,
            'system',
            `Add-On Order for Table ${tbl?.tableNumber || ''}`,
            `${newItems.map((i) => `${i.qty}x ${i.name}`).join(', ')} added to booking ${b.id}.`
          )
        );
      }
    },
    [db.bookings, db.restaurants, db.tables, persistNotification]
  );

  const completeBookingBill = useCallback(
    (bookingId: string, finalMethod: FinalPaymentMethod) => {
      const b = db.bookings.find((x) => x.id === bookingId);
      if (!b) return;
      const rest = db.restaurants.find((r) => r.id === b.restaurantId);
      const cust = currentUser || db.users.find((u) => u.id === b.customerId);
      const tbl = db.tables.find((t) => t.id === b.tableId);
      const wa = db.whatsappSettings.find((w) => w.restaurantId === b.restaurantId);
      const earnedPoints = Math.floor(b.total / 100);
      const completedAt = new Date().toISOString();
      const billText = renderWhatsAppTemplate(
        wa?.templates?.bill_ready || DEFAULT_WHATSAPP_TEMPLATES.bill_ready,
        buildBookingTemplateVars(b, cust, rest, tbl?.tableNumber || b.tableId)
      );
      const nextLog: WhatsAppMessageEntry[] = [
        ...b.whatsappLog,
        {
          id: `msg_${Date.now()}`,
          template: 'bill_ready',
          senderLabel: rest?.name || 'WaitZero',
          recipientRole: 'customer',
          text: billText,
          time: completedAt,
          viaLabel: getWhatsAppSenderLabel(wa),
        },
      ];
      const slotId = makeSlotDocId(b.restaurantId, b.date, b.time, b.tableId);
      const nextPoints = (cust?.loyaltyPoints || 0) + earnedPoints;

      setDb((prev) => ({
        ...prev,
        bookings: prev.bookings.map((x) =>
          x.id === bookingId
            ? {
                ...x,
                status: 'Completed',
                finalPaymentMethod: finalMethod,
                completedAt,
                whatsappLog: nextLog,
              }
            : x
        ),
        tables: prev.tables.map((t) =>
          t.id === b.tableId ? { ...t, status: 'Cleaning', lastBookingId: bookingId } : t
        ),
        tableSlots: prev.tableSlots.map((s) => (s.id === slotId ? { ...s, isActive: false } : s)),
        users: prev.users.map((u) =>
          u.id === b.customerId ? { ...u, loyaltyPoints: u.loyaltyPoints + earnedPoints } : u
        ),
      }));
      if (currentUser && currentUser.id === b.customerId) {
        setCurrentUser((prev) => (prev ? { ...prev, loyaltyPoints: nextPoints } : prev));
      }

      void (async () => {
        const batch = writeBatch(firestoreDb);
        batch.update(doc(firestoreDb, 'bookings', bookingId), {
          status: 'Completed',
          finalPaymentMethod: finalMethod,
          completedAt,
          whatsappLog: nextLog,
          updatedAt: serverTimestamp(),
        });
        if (tbl) {
          batch.update(doc(firestoreDb, 'restaurants', b.restaurantId, 'tables', b.tableId), {
            status: 'Cleaning',
            lastBookingId: bookingId,
            updatedAt: serverTimestamp(),
          });
        }
        batch.update(doc(firestoreDb, 'restaurants', b.restaurantId, 'tableSlots', slotId), {
          isActive: false,
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(firestoreDb, 'users', b.customerId), {
          loyaltyPoints: nextPoints,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        await persistNotification(
          createNotifObj(
            b.customerId,
            b.customerId,
            'payment',
            `Bill Paid — +${earnedPoints} Loyalty Points`,
            `Thank you for dining at ${rest?.name || 'the restaurant'}! You earned ${earnedPoints} loyalty points.`
          )
        );
      })().catch((err) => handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`));
    },
    [currentUser, db.bookings, db.restaurants, db.tables, db.users, db.whatsappSettings, persistNotification]
  );

  const cancelBookingByCustomer: StoreContextValue['cancelBookingByCustomer'] = useCallback(
    (bookingId, reason) => {
      const target = db.bookings.find((b) => b.id === bookingId);
      if (!target) return { refundAmount: 0 };
      const calc = calculateRefundForCancel(target);
      const rest = db.restaurants.find((r) => r.id === target.restaurantId);
      const tbl = db.tables.find((t) => t.id === target.tableId);
      const slotId = makeSlotDocId(target.restaurantId, target.date, target.time, target.tableId);

      setDb((prev) => ({
        ...prev,
        bookings: prev.bookings.map((x) =>
          x.id === bookingId
            ? {
                ...x,
                status: 'Cancelled',
                refundAmount: calc.refundAmount,
                cancelReason: reason || calc.ruleReason,
              }
            : x
        ),
        tables: prev.tables.map((t) =>
          t.id === target.tableId ? { ...t, status: 'Free', lastBookingId: bookingId } : t
        ),
        tableSlots: prev.tableSlots.map((s) => (s.id === slotId ? { ...s, isActive: false } : s)),
      }));

      void (async () => {
        const batch = writeBatch(firestoreDb);
        batch.update(doc(firestoreDb, 'bookings', bookingId), {
          status: 'Cancelled',
          refundAmount: calc.refundAmount,
          cancelReason: reason || calc.ruleReason,
          updatedAt: serverTimestamp(),
        });
        if (tbl) {
          batch.update(doc(firestoreDb, 'restaurants', target.restaurantId, 'tables', target.tableId), {
            status: 'Free',
            lastBookingId: bookingId,
            updatedAt: serverTimestamp(),
          });
        }
        batch.update(doc(firestoreDb, 'restaurants', target.restaurantId, 'tableSlots', slotId), {
          isActive: false,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        if (rest) {
          await persistNotification(
            createNotifObj(
              rest.ownerId,
              target.customerId,
              'system',
              `Booking Cancelled (${target.id})`,
              `Customer cancelled booking ${target.id}. Refund due: Rs. ${calc.refundAmount.toLocaleString()}.`
            )
          );
        }
      })().catch((err) => handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`));

      return { refundAmount: calc.refundAmount };
    },
    [db.bookings, db.restaurants, db.tables, persistNotification]
  );

  const updateBookingStatusByRestaurant = useCallback(
    (bookingId: string, status: BookingStatus) => {
      const b = db.bookings.find((x) => x.id === bookingId);
      if (!b) return;
      const shouldRelease = status === 'Cancelled' || status === 'NoShow';
      const prepStartedAt =
        status === 'Preparing' && !b.prepStartedAt ? new Date().toISOString() : b.prepStartedAt;
      const slotId = makeSlotDocId(b.restaurantId, b.date, b.time, b.tableId);
      const tbl = db.tables.find((t) => t.id === b.tableId);

      setDb((prev) => ({
        ...prev,
        bookings: prev.bookings.map((x) =>
          x.id === bookingId ? { ...x, status, prepStartedAt } : x
        ),
        tables: shouldRelease
          ? prev.tables.map((t) => (t.id === b.tableId ? { ...t, status: 'Free' } : t))
          : status === 'Served'
          ? prev.tables.map((t) => (t.id === b.tableId ? { ...t, status: 'Occupied' } : t))
          : prev.tables,
        tableSlots: shouldRelease
          ? prev.tableSlots.map((s) => (s.id === slotId ? { ...s, isActive: false } : s))
          : prev.tableSlots,
      }));

      void (async () => {
        const batch = writeBatch(firestoreDb);
        batch.update(
          doc(firestoreDb, 'bookings', bookingId),
          stripUndefined({
            status,
            prepStartedAt,
            updatedAt: serverTimestamp(),
          })
        );
        if (tbl && (shouldRelease || status === 'Served')) {
          batch.update(doc(firestoreDb, 'restaurants', b.restaurantId, 'tables', b.tableId), {
            status: shouldRelease ? 'Free' : 'Occupied',
            updatedAt: serverTimestamp(),
          });
        }
        if (shouldRelease) {
          batch.update(doc(firestoreDb, 'restaurants', b.restaurantId, 'tableSlots', slotId), {
            isActive: false,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        await persistNotification(
          createNotifObj(
            b.customerId,
            auth.currentUser?.uid || b.restaurantOwnerId || b.customerId,
            'system',
            `Booking ${b.id} Updated: ${status}`,
            status === 'Served'
              ? 'Your food is ready and being served!'
              : status === 'NoShow'
              ? 'Booking marked as No-Show by the restaurant.'
              : `Booking status changed to ${status}.`
          )
        );
      })().catch((err) => handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`));
    },
    [db.bookings, db.tables, persistNotification]
  );

  // Reviews, Favorites, Notifications
  const addReview: StoreContextValue['addReview'] = useCallback(
    ({ bookingId, customerId, restaurantId, rating, comment }) => {
      const cust = currentUser || db.users.find((u) => u.id === customerId);
      const rest = db.restaurants.find((r) => r.id === restaurantId);
      const id = `rev_${Date.now()}`;
      const review: Review = {
        id,
        bookingId,
        customerId,
        customerName: cust?.name || 'Customer',
        restaurantId,
        restaurantOwnerId: rest?.ownerId || '',
        rating,
        comment: comment.trim(),
        createdAt: new Date().toISOString(),
      };
      setDb((prev) => ({ ...prev, reviews: [review, ...prev.reviews] }));
      void setDoc(doc(firestoreDb, 'reviews', id), {
        ...review,
        createdAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, `reviews/${id}`));
    },
    [currentUser, db.restaurants, db.users]
  );

  const replyReview = useCallback((reviewId: string, reply: string) => {
    const repliedAt = new Date().toISOString();
    setDb((prev) => ({
      ...prev,
      reviews: prev.reviews.map((r) =>
        r.id === reviewId ? { ...r, reply: reply.trim(), repliedAt } : r
      ),
    }));
    void updateDoc(doc(firestoreDb, 'reviews', reviewId), {
      reply: reply.trim(),
      repliedAt,
      updatedAt: serverTimestamp(),
    }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `reviews/${reviewId}`));
  }, []);

  const toggleFavoriteRestaurant = useCallback(
    (userId: string, restaurantId: string) => {
      const existing = db.favorites.find((f) => f.userId === userId) || {
        userId,
        restaurantIds: [],
        dishIds: [],
      };
      const has = existing.restaurantIds.includes(restaurantId);
      const nextFav: UserFavorites = {
        ...existing,
        restaurantIds: has
          ? existing.restaurantIds.filter((id) => id !== restaurantId)
          : [...existing.restaurantIds, restaurantId],
      };
      setDb((prev) => ({
        ...prev,
        favorites: [nextFav, ...prev.favorites.filter((f) => f.userId !== userId)],
      }));
      void setDoc(doc(firestoreDb, 'favorites', userId), {
        ...nextFav,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.WRITE, `favorites/${userId}`));
    },
    [db.favorites]
  );

  const toggleFavoriteDish = useCallback(
    (userId: string, dishId: string) => {
      const existing = db.favorites.find((f) => f.userId === userId) || {
        userId,
        restaurantIds: [],
        dishIds: [],
      };
      const has = existing.dishIds.includes(dishId);
      const nextFav: UserFavorites = {
        ...existing,
        dishIds: has
          ? existing.dishIds.filter((id) => id !== dishId)
          : [...existing.dishIds, dishId],
      };
      setDb((prev) => ({
        ...prev,
        favorites: [nextFav, ...prev.favorites.filter((f) => f.userId !== userId)],
      }));
      void setDoc(doc(firestoreDb, 'favorites', userId), {
        ...nextFav,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.WRITE, `favorites/${userId}`));
    },
    [db.favorites]
  );

  const markAllNotificationsRead = useCallback(
    (userId: string) => {
      const unread = db.notifications.filter((n) => n.userId === userId && !n.isRead);
      setDb((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) =>
          n.userId === userId ? { ...n, isRead: true } : n
        ),
      }));
      if (unread.length === 0) return;
      void (async () => {
        const batch = writeBatch(firestoreDb);
        unread.forEach((n) => {
          batch.update(doc(firestoreDb, 'notifications', n.id), {
            isRead: true,
            updatedAt: serverTimestamp(),
          });
        });
        await batch.commit();
      })().catch((err) => handleFirestoreError(err, OperationType.UPDATE, 'notifications'));
    },
    [db.notifications]
  );

  const sendCustomerOfferNotification = useCallback(
    (restaurantId: string, customerId: string, offerText: string) => {
      const rest = db.restaurants.find((r) => r.id === restaurantId);
      const sender = auth.currentUser?.uid || rest?.ownerId || customerId;
      void persistNotification(
        createNotifObj(
          customerId,
          sender,
          'whatsapp',
          `Special Offer from ${rest?.name || 'Restaurant'}`,
          offerText
        )
      );
    },
    [db.restaurants, persistNotification]
  );

  const sendContactSupportMessage = useCallback(
    (userId: string | null, subject: string, message: string) => {
      if (!auth.currentUser || !userId) return;
      void persistNotification(
        createNotifObj(
          userId,
          auth.currentUser.uid,
          'system',
          `Support Inquiry Received: ${subject}`,
          message
        )
      );
    },
    [persistNotification]
  );

  return (
    <StoreContext.Provider
      value={{
        db,
        currentUser,
        firebaseUser,
        authReady,
        needsProfileSetup,
        hasAdmin,
        signInWithGoogle,
        completeGoogleSignup,
        signupWithEmail,
        loginWithEmail,
        resetPassword,
        changeAccountPassword,
        resendVerificationEmail,
        logout,
        updateProfile,
        completeAdminSetup,
        updateAdminSettings,
        approveRestaurant,
        suspendRestaurant,
        unsuspendRestaurant,
        deleteRestaurant,
        toggleBlockCustomer,
        addAnnouncement,
        updateAnnouncement,
        deleteAnnouncement,
        saveRestaurantProfile,
        submitRestaurantGoLive,
        upsertMenuItem,
        deleteMenuItem,
        upsertTable,
        deleteTable,
        setTableStatus,
        saveWhatsAppSettings,
        createBooking,
        resubmitBookingPayment,
        approveBookingPayment,
        rejectBookingPayment,
        respondTMinus3h,
        confirmCustomerArrival,
        addItemsToBooking,
        completeBookingBill,
        cancelBookingByCustomer,
        updateBookingStatusByRestaurant,
        addReview,
        replyReview,
        toggleFavoriteRestaurant,
        toggleFavoriteDish,
        markAllNotificationsRead,
        sendCustomerOfferNotification,
        sendContactSupportMessage,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}
