const Booking = require('../models/Booking');
const Customer = require('../models/Customer');
const Room = require('../models/Room');

const makeError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const createBooking = async (req, res, next) => {
  try {
    const { customerId, roomId, checkInDate, checkOutDate, numberOfGuests } = req.body;

    const customer = await Customer.findById(customerId);
    if (!customer) return next(makeError('Customer not found', 404));

    const room = await Room.findById(roomId);
    if (!room) return next(makeError('Room not found', 404));

    if (room.status !== 'Available') {
      return next(makeError('Room is currently under Maintenance', 400));
    }

    if (numberOfGuests > room.capacity) {
      return next(
        makeError(`numberOfGuests (${numberOfGuests}) exceeds room capacity (${room.capacity})`, 400)
      );
    }

    const checkIn = new Date(checkInDate);
    const checkOut = new Date(checkOutDate);
    if (Number.isNaN(checkIn.getTime()) || Number.isNaN(checkOut.getTime())) {
      return next(makeError('Invalid checkInDate or checkOutDate', 400));
    }
    if (checkOut <= checkIn) {
      return next(makeError('checkOutDate must be after checkInDate', 400));
    }

    // Prevent double-booking a room for overlapping Confirmed dates
    const overlappingBooking = await Booking.findOne({
      roomId,
      bookingStatus: 'Confirmed',
      checkInDate: { $lt: checkOut },
      checkOutDate: { $gt: checkIn },
    });
    if (overlappingBooking) {
      return next(makeError('Room is already booked for the selected dates', 409));
    }

    const nights = Math.ceil((checkOut - checkIn) / (1000 * 60 * 60 * 24));
    const totalAmount = nights * room.pricePerNight;

    const booking = await Booking.create({
      customerId,
      roomId,
      checkInDate: checkIn,
      checkOutDate: checkOut,
      numberOfGuests,
      totalAmount,
    });

    const populatedBooking = await Booking.findById(booking._id)
      .populate('customerId', 'customerName email phone')
      .populate('roomId', 'roomNumber roomType pricePerNight');

    res.status(201).json({ success: true, data: populatedBooking });
  } catch (error) {
    next(error);
  }
};

const getAllBookings = async (req, res, next) => {
  try {
    const bookings = await Booking.find()
      .populate('customerId', 'customerName email phone')
      .populate('roomId', 'roomNumber roomType pricePerNight')
      .sort({ bookingDate: -1 });
    res.status(200).json({ success: true, count: bookings.length, data: bookings });
  } catch (error) {
    next(error);
  }
};

const getBookingById = async (req, res, next) => {
  try {
    const booking = await Booking.findById(req.params.id)
      .populate('customerId', 'customerName email phone')
      .populate('roomId', 'roomNumber roomType pricePerNight');
    if (!booking) return next(makeError('Booking not found', 404));
    res.status(200).json({ success: true, data: booking });
  } catch (error) {
    next(error);
  }
};

const getBookingsByCustomer = async (req, res, next) => {
  try {
    const bookings = await Booking.find({ customerId: req.params.customerId })
      .populate('customerId', 'customerName email phone')
      .populate('roomId', 'roomNumber roomType pricePerNight')
      .sort({ bookingDate: -1 });
    res.status(200).json({ success: true, count: bookings.length, data: bookings });
  } catch (error) {
    next(error);
  }
};

const cancelBooking = async (req, res, next) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) return next(makeError('Booking not found', 404));

    if (booking.bookingStatus === 'Cancelled') {
      return next(makeError('Booking is already cancelled', 400));
    }

    booking.bookingStatus = 'Cancelled';
    await booking.save();

    res.status(200).json({ success: true, data: booking });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createBooking,
  getAllBookings,
  getBookingById,
  getBookingsByCustomer,
  cancelBooking,
};