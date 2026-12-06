import {
  getProfile,
  updateProfile,
  changeProfileEmail,
} from '../services/profileService.js';

export async function getMyProfile(req, res, next) {
  try {
    const data = await getProfile(req.user);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updateMyProfile(req, res, next) {
  try {
    const data = await updateProfile(req.body || {}, req.user);
    res.status(200).json({
      success: true,
      message: 'Профиль обновлён',
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function changeMyProfileEmail(req, res, next) {
  try {
    const data = await changeProfileEmail(req.body || {}, req.user);
    res.status(200).json({
      success: true,
      message: 'Email обновлён',
      data,
    });
  } catch (err) {
    next(err);
  }
}
