import * as authService from '../services/auth.service.js';
import * as tokenService from '../services/token.service.js';
import { REFRESH_COOKIE, setRefreshCookie, clearRefreshCookie } from '../utils/cookies.js';

// The ACCESS token goes in the JSON body (the frontend keeps it in memory, a JS variable).
// The REFRESH token goes ONLY in the httpOnly cookie, never in the body, so page JS never sees it.

export async function register(req, res) {
  const { user, accessToken, refreshToken } = await authService.register(req.body);
  setRefreshCookie(res, refreshToken);
  res.status(201).json({ success: true, token: accessToken, data: user });
}

export async function login(req, res) {
  const { user, accessToken, refreshToken } = await authService.login(req.body);
  setRefreshCookie(res, refreshToken);
  res.status(200).json({ success: true, token: accessToken, data: user });
}

// req.user was set by the `protect` middleware, so this only runs for a valid token.
export async function getMe(req, res) {
  res.status(200).json({ success: true, data: req.user });
}

// The browser sends the cookie by itself; cookie-parser puts it in req.cookies.
export async function refresh(req, res) {
  try {
    const { accessToken, refreshToken } = await tokenService.rotate(req.cookies?.[REFRESH_COOKIE]);
    setRefreshCookie(res, refreshToken);
    res.status(200).json({ success: true, token: accessToken });
  } catch (err) {
    clearRefreshCookie(res); // a dead cookie is useless: tell the browser to drop it
    throw err; // the error handler still sends the 401
  }
}

// No `protect` here on purpose: the access token may already be expired when the user
// clicks "Log out", and logging out must still work. 204 = done, nothing to send back.
export async function logout(req, res) {
  await tokenService.revoke(req.cookies?.[REFRESH_COOKIE]);
  clearRefreshCookie(res);
  res.status(204).end();
}

// Needs `protect`: we must know WHOSE sessions to end.
export async function logoutAll(req, res) {
  await tokenService.revokeAllForUser(req.user._id);
  clearRefreshCookie(res);
  res.status(204).end();
}
