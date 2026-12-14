import * as authService from '../services/auth.service.js';

export async function register(req, res) {
  const { user, token } = await authService.register(req.body);
  res.status(201).json({ success: true, token, data: user });
}

export async function login(req, res) {
  const { user, token } = await authService.login(req.body);
  res.status(200).json({ success: true, token, data: user });
}

// req.user was set by the `protect` middleware, so this only runs for a valid token.
export async function getMe(req, res) {
  res.status(200).json({ success: true, data: req.user });
}
