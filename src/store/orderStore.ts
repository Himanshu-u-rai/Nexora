import { create } from 'zustand';
import {
  Order,
  getAllOrders,
  getOrdersByDate,
  createOrder,
  updateOrder,
  deleteOrder,
  markOrderDelivered,
  CreateOrderPayload,
} from '../services/orderService';
import dayjs from 'dayjs';

type OrderState = {
  orders: Order[];
  selectedDate: string;
  loading: boolean;
  fetchOrders: () => Promise<void>;
  fetchOrdersByDate: (date: string) => Promise<void>;
  setSelectedDate: (date: string) => void;
  addOrder: (payload: CreateOrderPayload) => Promise<number>;
  editOrder: (id: number, payload: CreateOrderPayload) => Promise<void>;
  removeOrder: (id: number) => Promise<void>;
  deliverOrder: (id: number) => Promise<void>;
};

export const useOrderStore = create<OrderState>()((set, get) => ({
  orders: [],
  selectedDate: dayjs().format('YYYY-MM-DD'),
  loading: false,

  fetchOrders: async () => {
    set({ loading: true });
    try {
      const orders = await getAllOrders();
      set({ orders });
    } finally {
      set({ loading: false });
    }
  },

  fetchOrdersByDate: async (date) => {
    set({ loading: true });
    try {
      const orders = await getOrdersByDate(date);
      set({ orders });
    } finally {
      set({ loading: false });
    }
  },

  setSelectedDate: (date) => {
    set({ selectedDate: date });
    void get().fetchOrdersByDate(date);
  },

  addOrder: async (payload) => {
    const id = await createOrder(payload);
    await get().fetchOrdersByDate(get().selectedDate);
    return id;
  },

  editOrder: async (id, payload) => {
    await updateOrder(id, payload);
    await get().fetchOrdersByDate(get().selectedDate);
  },

  removeOrder: async (id) => {
    await deleteOrder(id);
    await get().fetchOrdersByDate(get().selectedDate);
  },

  deliverOrder: async (id) => {
    await markOrderDelivered(id);
    await get().fetchOrdersByDate(get().selectedDate);
  },
}));
