import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import mongoose from 'mongoose';
import request from 'supertest';

const createTransport = jest.fn(() => ({ sendMail: jest.fn().mockResolvedValue({}) }));
jest.unstable_mockModule('nodemailer', () => ({
  default: {
    createTransport,
    createTestAccount: jest.fn().mockResolvedValue({ user: 'test', pass: 'test' }),
    getTestMessageUrl: jest.fn().mockReturnValue(false),
  },
}));
const { sendMail: realSendMail } = await import('../mailing/sendMail.js');

const sendMail = jest.fn(() => new Promise(() => {}));
jest.unstable_mockModule('../mailing/sendMail.js', () => ({ sendMail }));

let app;
let Order;
let productId;

beforeAll(async () => {
  const { createApp } = await import('../createApp.js');
  app = await createApp();
  ({ default: Order } = await import('../models/orderModel.js'));
  const { default: Product } = await import('../models/productModel.js');
  const product = await Product.create({
    name: 'Email Test Product',
    price: 10,
    images: ['img.jpg'],
    category: 'test',
    isClothing: false,
    countInStock: { stock: 10 },
    visible: true,
  });
  productId = product._id.toString();
});

afterAll(async () => {
  await mongoose.disconnect();
});

describe('Email delivery', () => {
  it('saves and responds to a new order while both emails remain pending', async () => {
    const shippingDetails = {
      email: 'test@example.com',
      phoneNumber: '+351910000000',
      fullName: 'Test User',
      address: 'Rua Teste 1',
      city: 'Lisboa',
      postalCode: '1000-001',
      country: 'PT',
    };
    const res = await request(app)
      .post('/api/orders')
      .send({
        orderItems: [{ product: productId, qty: 1 }],
        shippingDetails,
        billingDetails: shippingDetails,
      })
      .timeout(2000);

    expect(res.status).toBe(201);
    const order = await Order.findOne({ confirmToken: res.body.order.confirmToken });
    expect(order).not.toBeNull();
    expect(order.shippingDetails.email).toBe(shippingDetails.email);
    expect(sendMail).toHaveBeenCalledTimes(2);
  });

  it.each(['gmail', 'ethereal'])('sets SMTP timeouts for %s', async (service) => {
    const previousClientId = process.env.MAILING_SERVICE_CLIENT_ID;
    const previousDisableEmails = process.env.DISABLE_EMAILS;
    process.env.DISABLE_EMAILS = 'false';
    if (service === 'gmail') process.env.MAILING_SERVICE_CLIENT_ID = 'test-client';
    else delete process.env.MAILING_SERVICE_CLIENT_ID;
    createTransport.mockClear();

    try {
      await realSendMail({ to: 'test@example.com', subject: 'Test', text: 'Test' });
      expect(createTransport).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionTimeout: 10000,
          greetingTimeout: 10000,
          socketTimeout: 20000,
          ...(service === 'gmail' ? { service: 'gmail' } : { host: 'smtp.ethereal.email' }),
        })
      );
    } finally {
      if (previousClientId === undefined) delete process.env.MAILING_SERVICE_CLIENT_ID;
      else process.env.MAILING_SERVICE_CLIENT_ID = previousClientId;
      if (previousDisableEmails === undefined) delete process.env.DISABLE_EMAILS;
      else process.env.DISABLE_EMAILS = previousDisableEmails;
    }
  });
});
