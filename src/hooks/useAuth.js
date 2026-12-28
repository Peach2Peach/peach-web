import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { clearCache } from "./useApi.js";
import { invalidateUserPMs } from "./useUserPMs.js";
import { clearWalletCache } from "./useWallet.js";
import { resetSessionExpiredFlag } from "../utils/sessionGuard.js";

// Module-level subscribers so every useAuth() consumer re-renders when the
// blocked-users list changes (after a block/unblock action anywhere in the app).
const blockedUsersSubscribers = new Set();

function notifyBlockedUsers(value) {
  for (const fn of blockedUsersSubscribers) fn(value);
}

/**
 * Refresh the blocked-users count from GET /v069/selfUser (`blockedUserIds`),
 * the same source as the mobile app's counter. Not /selfUser/blockedUsers: that
 * loads every blocked user's full record, so one bad record fails the request.
 *
 * Stored as { count } on window.__PEACH_AUTH__.blockedUsers and in
 * sessionStorage. On failure the prior value is kept; null means "not known",
 * which must not be displayed as 0.
 */
export async function refreshBlockedUsers() {
  const auth = window.__PEACH_AUTH__;
  if (!auth?.token || !auth?.baseUrl) return;
  let ids;
  try {
    const v069Base = auth.baseUrl.replace(/\/v1$/, "/v069");
    const res = await fetch(`${v069Base}/selfUser`, {
      headers: { Authorization: `Bearer ${auth.token}` },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    ids = (data?.user ?? data)?.blockedUserIds;
    if (!Array.isArray(ids)) throw new Error("blockedUserIds missing");
  } catch (err) {
    console.warn("[useAuth] blocked-users count refresh failed:", err.message);
    return;
  }
  // Logged out (or switched account) while fetching: don't re-persist the old session.
  if (window.__PEACH_AUTH__ !== auth) return;
  auth.blockedUsers = { count: ids.length };
  try { sessionStorage.setItem("peach_auth", JSON.stringify(auth)); } catch {}
  notifyBlockedUsers(auth.blockedUsers);
}

export function useAuth() {
  const auth = window.__PEACH_AUTH__ ?? null;
  const navigate = useNavigate();

  const [isLoggedIn, setIsLoggedIn] = useState(() => {
    if (window.__PEACH_AUTH__) return true;
    try { return localStorage.getItem("peach_logged_in") !== "false"; } catch { return true; }
  });

  const [showAvatarMenu, setShowAvatarMenu] = useState(false);

  const [blockedUsers, setBlockedUsers] = useState(
    () => window.__PEACH_AUTH__?.blockedUsers ?? null
  );

  useEffect(() => {
    blockedUsersSubscribers.add(setBlockedUsers);
    return () => { blockedUsersSubscribers.delete(setBlockedUsers); };
  }, []);

  const handleLogin = () => {
    navigate("/");
  };

  const handleLogout = () => {
    clearCache();
    invalidateUserPMs();
    clearWalletCache();
    resetSessionExpiredFlag();
    window.__PEACH_AUTH__ = null;
    setIsLoggedIn(false);
    setShowAvatarMenu(false);
    notifyBlockedUsers(null);
    try { localStorage.setItem("peach_logged_in", "false"); } catch {}
    try { sessionStorage.removeItem("peach_auth"); } catch {}
  };

  return {
    auth, isLoggedIn, setIsLoggedIn, handleLogin, handleLogout,
    showAvatarMenu, setShowAvatarMenu,
    blockedUsers, refreshBlockedUsers,
  };
}
