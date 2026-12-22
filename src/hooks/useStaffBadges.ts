import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  loadCachedStaffBadges,
  staffStatusToBadge,
  subscribeToStaffBadges,
  type AdminUserStatus,
} from '../engine/adminService';
import type { StaffBadgeRecord } from '../types/admin';

let sharedStaffBadges = loadCachedStaffBadges();
let activeSubscriberCount = 0;
let activeFirestoreUnsub: (() => void) | null = null;
const listenerCallbacks = new Set<(map: Map<string, StaffBadgeRecord>) => void>();

function ensureSharedSubscription(enabled: boolean): void {
  if (!enabled) return;
  if (activeFirestoreUnsub) return;
  activeFirestoreUnsub = subscribeToStaffBadges(
    (nextMap) => {
      sharedStaffBadges = nextMap;
      listenerCallbacks.forEach((cb) => cb(nextMap));
    },
    () => {
      // Fall back quietly to cached staff badges if offline or awaiting rules
    }
  );
}

/**
 * Shared live map of verified public staff badges keyed by Firebase UID.
 * Works for guests and Google players alike using a single shared Firestore listener
 * backed by localStorage cache so mounting across game cards never spawns duplicate listeners.
 */
export function useStaffBadges(
  user?: User | null,
  myAdminStatus?: AdminUserStatus | null
): Map<string, StaffBadgeRecord> {
  const [badges, setBadges] = useState<Map<string, StaffBadgeRecord>>(() => {
    const initial = new Map(sharedStaffBadges);
    if (user?.uid && myAdminStatus?.isAdmin && !initial.has(user.uid)) {
      const selfBadge = staffStatusToBadge(user.uid, myAdminStatus);
      if (selfBadge) initial.set(user.uid, selfBadge);
    }
    return initial;
  });

  useEffect(() => {
    activeSubscriberCount += 1;
    const handleUpdate = (next: Map<string, StaffBadgeRecord>) => {
      const merged = new Map(next);
      if (user?.uid && myAdminStatus?.isAdmin && !merged.has(user.uid)) {
        const selfBadge = staffStatusToBadge(user.uid, myAdminStatus);
        if (selfBadge) merged.set(user.uid, selfBadge);
      }
      setBadges(merged);
    };
    listenerCallbacks.add(handleUpdate);

    if (user) {
      ensureSharedSubscription(true);
    }

    // Immediate emit with current shared map + self admin fallback
    handleUpdate(sharedStaffBadges);

    return () => {
      listenerCallbacks.delete(handleUpdate);
      activeSubscriberCount = Math.max(0, activeSubscriberCount - 1);
      if (activeSubscriberCount === 0 && activeFirestoreUnsub) {
        activeFirestoreUnsub();
        activeFirestoreUnsub = null;
      }
    };
  }, [user, myAdminStatus?.isAdmin, myAdminStatus?.isOwner, myAdminStatus?.role, myAdminStatus?.roleName]);

  return badges;
}
