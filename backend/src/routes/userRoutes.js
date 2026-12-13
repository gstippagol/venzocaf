const express = require('express');
const router = express.Router();
const {
  getUsers,
  createUser,
  updateUserStatus,
  deleteUser,
  resetUserPassword,
} = require('../controllers/userController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');

router.use(protect);
router.use(authorize('admin'));

router.route('/')
  .get(getUsers)
  .post(createUser);

router.patch('/:id/status', updateUserStatus);
router.patch('/:id/reset-password', resetUserPassword);
router.delete('/:id', deleteUser);

module.exports = router;
