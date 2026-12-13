import React, { useEffect, useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft, Check, ChefHat, Clock3, Flame, Minus, Plus, ShoppingBag,
  ShoppingCart, Trash2, X, ClipboardList, LogOut, RefreshCw, QrCode,
  Utensils, CircleCheck, Bike, Search, MessageCircle
} from 'lucide-react';
import { MENU, money } from './data';
import { hasSupabase, supabase } from './supabase';

const DEMO_KEY = 'veeras-demo-orders';
const CUSTOMER_ORDERS_KEY = 'veeras-customer-orders-v1';
const LEGACY_ACTIVE_ORDER_KEY = 'veeras-active-order';
const STATUSES = ['Received', 'Preparing', 'Ready', 'Completed', 'Cancelled'];

const readDemoOrders = () => {
  try {
    return JSON.parse(localStorage.getItem(DEMO_KEY) || '[]');
  } catch {
    return [];
  }
};

const writeDemoOrders = (orders) =>
  localStorage.setItem(DEMO_KEY, JSON.stringify(orders));

const makeCode = () => `V${Math.floor(1000 + Math.random() * 9000)}`;

const getWhatsAppNumber = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '');

  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;

  return '';
};

function Header({ onCart, count, onOrders, orderCount = 0, admin = false }) {
  return (
    <header className="topbar">
      <a className="brand" href={admin ? '/' : '#top'}>
        <span className="brand-mark"><Flame size={23}/></span>
        <span>
          <b>VEERA'S</b>
          <small>CHILLI CHICKEN</small>
        </span>
      </a>

      <div className="top-actions">
        {admin ? (
          <a className="admin-link" href="/">Customer Menu</a>
        ) : (
          <>
            <button className="secondary" onClick={onOrders} type="button">
              <ClipboardList size={17}/> My Orders <span>{orderCount}</span>
            </button>
            <button className="cart-button" onClick={onCart} type="button">
              <ShoppingCart size={18}/> Cart <span>{count}</span>
            </button>
          </>
        )}
      </div>
    </header>
  );
}

function ProductCard({ item, qty, add, remove }) {
  return (
    <article className="product-card">
      <div className="food-art">
        <span className="food-emoji">
          {item.id === 'quail' ? '🍗' :
           item.id === 'lolly-pop' ? '🍢' : '🌶️'}
        </span>
        {item.popular && <span className="popular">POPULAR</span>}
      </div>

      <div className="product-info">
        <div>
          <h3>{item.name}</h3>
          <p>{item.detail}</p>
        </div>

        <div className="product-bottom">
          <strong>{money(item.price)}</strong>

          {qty > 0 ? (
            <div className="qty-control">
              <button onClick={remove} aria-label="Decrease">
                <Minus size={15}/>
              </button>
              <b>{qty}</b>
              <button onClick={add} aria-label="Increase">
                <Plus size={15}/>
              </button>
            </div>
          ) : (
            <button className="add-button" onClick={add}>
              <Plus size={15}/> Add
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function CartDrawer({ open, onClose, cart, setQty, total, onCheckout }) {
  if (!open) return null;

  const items = MENU.filter(x => cart[x.id] > 0);

  return (
    <div className="overlay" onMouseDown={onClose}>
      <aside className="drawer" onMouseDown={e => e.stopPropagation()}>
        <div className="drawer-head">
          <div>
            <span className="eyebrow">YOUR ORDER</span>
            <h2>Shopping cart</h2>
          </div>
          <button className="icon-button" onClick={onClose}>
            <X/>
          </button>
        </div>

        {items.length === 0 ? (
          <div className="empty">
            <ShoppingBag size={38}/>
            <h3>Your cart is empty</h3>
            <p>Add something delicious from the menu.</p>
          </div>
        ) : (
          <>
            <div className="cart-lines">
              {items.map(item => (
                <div className="cart-line" key={item.id}>
                  <div className="mini-food">🌶️</div>

                  <div className="cart-name">
                    <b>{item.name}</b>
                    <small>{item.detail} · {money(item.price)}</small>
                  </div>

                  <div className="qty-control">
                    <button onClick={() => setQty(item.id, cart[item.id]-1)}>
                      <Minus size={14}/>
                    </button>
                    <b>{cart[item.id]}</b>
                    <button onClick={() => setQty(item.id, cart[item.id]+1)}>
                      <Plus size={14}/>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="bill">
              <div>
                <span>Subtotal</span>
                <b>{money(total)}</b>
              </div>
              <div>
                <span>Pickup</span>
                <b className="green">Free</b>
              </div>
              <div className="grand">
                <span>Total</span>
                <b>{money(total)}</b>
              </div>
            </div>

            <button className="primary full" onClick={onCheckout}>
              Continue to checkout <span>→</span>
            </button>

            <p className="tiny-note">
              Payment at the counter: Cash or UPI.
            </p>
          </>
        )}
      </aside>
    </div>
  );
}

function Checkout({ cart, total, onBack, onPlaced }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [payment, setPayment] = useState('cash');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const place = async (e) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) {
      return setError('Please enter your name.');
    }

    if (!/^[0-9]{10}$/.test(phone)) {
      return setError('Enter a valid 10-digit mobile number.');
    }

    setBusy(true);

    try {
      const items = MENU
        .filter(x => cart[x.id] > 0)
        .map(x => ({
          product_id: x.id,
          quantity: cart[x.id]
        }));

      let order;

      if (hasSupabase) {
        const { data, error: rpcError } = await supabase.rpc('place_order', {
          p_customer_name: name.trim(),
          p_phone: phone,
          p_payment_method: payment,
          p_items: items
        });

        if (rpcError) throw rpcError;
        order = data;
      } else {
        const code = makeCode();

        order = {
          id: crypto.randomUUID(),
          order_number: code,
          access_token: crypto.randomUUID(),
          total_amount: total,
          status: 'Received'
        };

        const current = readDemoOrders();

        current.unshift({
          ...order,
          customer_name: name.trim(),
          phone,
          payment_method: payment,
          created_at: new Date().toISOString(),
          items: MENU
            .filter(x => cart[x.id] > 0)
            .map(x => ({
              ...x,
              quantity: cart[x.id]
            }))
        });

        writeDemoOrders(current);
      }

      onPlaced({
        ...order,
        customer_name: name.trim(),
        phone,
        payment_method: payment
      });

    } catch (err) {
      setError(err.message || 'Could not place order. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="checkout-wrap">
      <button className="back-link" onClick={onBack}>
        <ArrowLeft size={17}/> Back to menu
      </button>

      <div className="checkout-card">
        <div className="checkout-title">
          <span className="eyebrow">ALMOST THERE</span>
          <h1>Checkout</h1>
          <p>Enter your details and place your order.</p>
        </div>

        <div className="checkout-summary">
          <b>Order total</b>
          <strong>{money(total)}</strong>
        </div>

        <form onSubmit={place} className="checkout-form">
          <label>
            Your name
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Enter your name"
              maxLength={60}
              required
            />
          </label>

          <label>
            Mobile number
            <input
              value={phone}
              onChange={e => setPhone(
                e.target.value.replace(/\D/g, '').slice(0, 10)
              )}
              placeholder="10-digit mobile number"
              inputMode="numeric"
              required
            />
          </label>

          <fieldset>
            <legend>Payment method</legend>

            <label className={`payment-option ${payment==='cash'?'selected':''}`}>
              <input
                type="radio"
                name="payment"
                value="cash"
                checked={payment==='cash'}
                onChange={() => setPayment('cash')}
              />
              <span className="payment-icon">💵</span>
              <span>
                <b>Cash</b>
                <small>Pay at the counter</small>
              </span>
              <i/>
            </label>

            <label className={`payment-option ${payment==='upi'?'selected':''}`}>
              <input
                type="radio"
                name="payment"
                value="upi"
                checked={payment==='upi'}
                onChange={() => setPayment('upi')}
              />
              <span className="payment-icon">📱</span>
              <span>
                <b>UPI</b>
                <small>Pay at the counter by UPI QR</small>
              </span>
              <i/>
            </label>
          </fieldset>

          {error && <p className="error">{error}</p>}

          <button className="primary full" disabled={busy}>
            {busy ? 'Placing order…' : `Place order · ${money(total)}`}
          </button>
        </form>

        <p className="tiny-note">
          Your order will be sent to the shop. Please collect it when the order is ready.
        </p>
      </div>
    </main>
  );
}

const readCustomerOrders = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(CUSTOMER_ORDERS_KEY) || '[]');
    if (Array.isArray(saved) && saved.length) return saved;

    // Migrate the previous single-order session storage entry.
    const legacy = sessionStorage.getItem(LEGACY_ACTIVE_ORDER_KEY);
    if (legacy) {
      const oldOrder = JSON.parse(legacy);
      const migrated = oldOrder ? [oldOrder] : [];
      localStorage.setItem(CUSTOMER_ORDERS_KEY, JSON.stringify(migrated));
      return migrated;
    }
    return [];
  } catch (error) {
    console.error('Could not restore saved customer orders:', error);
    return [];
  }
};

function CustomerOrdersDrawer({ open, onClose, orders, onRefresh, refreshing }) {
  if (!open) return null;

  const activeCount = orders.filter(order =>
    !['Completed', 'Cancelled'].includes(order.status)
  ).length;

  return (
    <div className="overlay" onMouseDown={onClose}>
      <aside className="drawer" onMouseDown={e => e.stopPropagation()}>
        <div className="drawer-head">
          <div>
            <span className="eyebrow">ORDER TRACKING</span>
            <h2>My Orders ({orders.length})</h2>
            <small>{activeCount} active order{activeCount === 1 ? '' : 's'}</small>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close orders">
            <X/>
          </button>
        </div>

        {orders.length === 0 ? (
          <div className="empty">
            <ClipboardList size={38}/>
            <h3>No orders yet</h3>
            <p>Your placed orders will appear here.</p>
          </div>
        ) : (
          <div className="orders-list">
            {orders.map((order, index) => (
              <article className="order-card" key={order.id || order.order_number || index}>
                <div className="order-card-top">
                  <div>
                    <span className="order-no">#{order.order_number || order.id}</span>
                    <b>{order.customer_name || 'Customer'}</b>
                    <small>
                      {order.created_at
                        ? new Date(order.created_at).toLocaleString('en-IN')
                        : 'Recently placed'}
                    </small>
                  </div>
                  <strong>{money(order.total_amount || 0)}</strong>
                </div>

                {order.items?.length > 0 && (
                  <div className="order-items">
                    {order.items.map((item, itemIndex) => (
                      <span key={`${order.id || index}-${itemIndex}`}>
                        {item.product_name || item.name} × {item.quantity}
                      </span>
                    ))}
                  </div>
                )}

                <div className="order-card-bottom">
                  <span className="payment-tag">
                    {order.payment_method === 'upi' ? 'UPI' : 'Cash'} at counter
                  </span>
                  <span className="status-pill">{order.status || 'Received'}</span>
                </div>

                {!['Completed', 'Cancelled'].includes(order.status) && (
                  <p className="tiny-note">
                    <Clock3 size={14}/> Status updates automatically.
                  </p>
                )}
              </article>
            ))}
          </div>
        )}

        <button className="secondary full" onClick={onRefresh} disabled={refreshing} type="button">
          <RefreshCw size={16}/> {refreshing ? 'Refreshing…' : 'Refresh order status'}
        </button>
        <button className="primary full" onClick={onClose} type="button">
          Continue shopping
        </button>
      </aside>
    </div>
  );
}

function CustomerApp() {
  const [cart, setCart] = useState({});
  const [cartOpen, setCartOpen] = useState(false);
  const [checkout, setCheckout] = useState(false);
  const [orders, setOrders] = useState(() => readCustomerOrders());
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState('');
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOMER_ORDERS_KEY, JSON.stringify(orders));
    } catch (error) {
      console.error('Could not save customer order history:', error);
    }
  }, [orders]);

  const refreshOrderStatuses = async () => {
    if (!hasSupabase || refreshing) return;
    const pending = orders.filter(order =>
      order.id && order.access_token &&
      !['Completed', 'Cancelled'].includes(order.status)
    );
    if (!pending.length) return;

    setRefreshing(true);
    try {
      const results = await Promise.all(pending.map(async order => {
        try {
          const { data, error } = await supabase.rpc('get_order_status', {
            p_order_id: order.id,
            p_access_token: order.access_token
          });
          if (error) throw error;
          const result = Array.isArray(data) ? data[0] : data;
          return result?.status ? { id: order.id, status: result.status } : null;
        } catch (error) {
          console.error('Could not refresh order status:', error);
          return null;
        }
      }));

      const updates = results.filter(Boolean);
      if (updates.length) {
        setOrders(current => current.map(order => {
          const update = updates.find(item => item.id === order.id);
          return update ? { ...order, status: update.status } : order;
        }));
      }
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    const hasPending = orders.some(order =>
      order.id && order.access_token &&
      !['Completed', 'Cancelled'].includes(order.status)
    );
    if (!hasSupabase || !hasPending) return;
    const timer = setInterval(() => refreshOrderStatuses(), 10000);
    return () => clearInterval(timer);
  }, [orders]);

  const total = useMemo(
    () => MENU.reduce((sum, item) => sum + item.price * (cart[item.id] || 0), 0),
    [cart]
  );
  const count = Object.values(cart).reduce((sum, quantity) => sum + quantity, 0);
  const setQty = (id, qty) => setCart(current => ({ ...current, [id]: Math.max(0, qty) }));
  const filtered = MENU.filter(item =>
    (category === 'All' || item.category === category) &&
    `${item.name} ${item.detail}`.toLowerCase().includes(search.toLowerCase())
  );

  const handleOrderPlaced = order => {
    const savedOrder = {
      ...order,
      status: order.status || 'Received',
      created_at: order.created_at || new Date().toISOString(),
      items: MENU.filter(item => cart[item.id] > 0).map(item => ({
        ...item,
        quantity: cart[item.id]
      }))
    };

    setOrders(current => [
      savedOrder,
      ...current.filter(existing => existing.id !== savedOrder.id)
    ]);
    setCart({});
    setCartOpen(false);
    setCheckout(false);
    setNotice(`Order #${savedOrder.order_number || savedOrder.id} placed successfully.`);
    setOrdersOpen(true);
  };

  return (
    <>
      <Header
        count={count}
        onCart={() => setCartOpen(true)}
        onOrders={() => setOrdersOpen(true)}
        orderCount={orders.length}
      />

      {notice && (
        <div className="demo-alert" role="status" style={{ margin: '12px auto', maxWidth: 1100 }}>
          <b><CircleCheck size={16} style={{ display: 'inline', verticalAlign: 'middle' }}/> {notice}</b>
          <button type="button" onClick={() => setNotice('')} aria-label="Dismiss" style={{ float: 'right', border: 0, background: 'transparent', cursor: 'pointer' }}>
            <X size={16}/>
          </button>
        </div>
      )}

      {checkout ? (
        <Checkout
          cart={cart}
          total={total}
          onBack={() => setCheckout(false)}
          onPlaced={handleOrderPlaced}
        />
      ) : (
        <>
          <main id="top">
            <section className="hero">
              <div className="hero-copy">
                <span className="hero-tag"><Flame size={14}/> FRESH · HOT · SPICY</span>
                <h1>Craving something<br/><em>spicy?</em></h1>
                <p>Freshly prepared chilli chicken, made hot and served with love.</p>
                <a href="#menu" className="hero-cta">Explore menu <span>↓</span></a>
                <div className="hero-foot">
                  <span><ChefHat size={16}/> Made fresh to order</span>
                  <span><Utensils size={16}/> Quick pickup</span>
                </div>
              </div>
              <div className="hero-image">
                <img src="/menu-poster.png" alt="Veera's Chilli Chicken menu poster"/>
                <div className="hero-sticker">HOT<br/> & FRESH</div>
              </div>
            </section>

            <section className="menu-section" id="menu">
              <div className="section-heading">
                <div>
                  <span className="eyebrow">MADE FOR YOUR CRAVINGS</span>
                  <h2>Our Menu<span>.</span></h2>
                </div>
                <div className="search-box">
                  <Search size={17}/>
                  <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search menu"/>
                </div>
              </div>

              <div className="filters">
                {['All', 'Chicken', 'Special'].map(itemCategory => (
                  <button key={itemCategory} className={category === itemCategory ? 'active' : ''} onClick={() => setCategory(itemCategory)}>
                    {itemCategory}
                  </button>
                ))}
              </div>

              <div className="product-grid">
                {filtered.map(item => (
                  <ProductCard
                    key={item.id}
                    item={item}
                    qty={cart[item.id] || 0}
                    add={() => setQty(item.id, (cart[item.id] || 0) + 1)}
                    remove={() => setQty(item.id, (cart[item.id] || 0) - 1)}
                  />
                ))}
              </div>
              {filtered.length === 0 && <div className="empty compact">No matching items found.</div>}
            </section>

            <section className="pickup-banner">
              <div className="pickup-symbol"><Bike size={25}/></div>
              <div>
                <b>Order now. Pick up fresh.</b>
                <p>Place your order online and collect it at the shop counter.</p>
              </div>
              <span className="pickup-free">NO DELIVERY CHARGE</span>
            </section>
          </main>

          <footer>
            <div className="brand">
              <span className="brand-mark"><Flame size={21}/></span>
              <span><b>VEERA'S</b><small>CHILLI CHICKEN</small></span>
            </div>
            <p>Freshly made. Full of flavour.</p>
            <small>© {new Date().getFullYear()} Veera's Chilli Chicken</small>
          </footer>
        </>
      )}

      {count > 0 && !checkout && (
        <button className="mobile-cart" onClick={() => setCartOpen(true)}>
          <ShoppingBag size={18}/> View cart · {count} items <b>{money(total)}</b>
        </button>
      )}

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        setQty={setQty}
        total={total}
        onCheckout={() => { setCartOpen(false); setCheckout(true); }}
      />

      <CustomerOrdersDrawer
        open={ordersOpen}
        onClose={() => setOrdersOpen(false)}
        orders={orders}
        onRefresh={refreshOrderStatuses}
        refreshing={refreshing}
      />
    </>
  );
}

function AdminApp() {
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = async () => {
    if (hasSupabase) {
      const { data, error } = await supabase
        .from('orders')
        .select('id,order_number,customer_name,phone,payment_method,total_amount,status,created_at,order_items(product_name,quantity,unit_price)')
        .order('created_at', { ascending: false })
        .limit(100);

      if (error) throw error;
      setOrders(data || []);
    } else {
      setOrders(readDemoOrders());
    }
  };

  useEffect(() => {
    if (!hasSupabase) {
      load().catch(e => setError(e.message));
      return;
    }

    supabase.auth.getSession().then(({ data }) => setSession(data.session));

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, s) => setSession(s)
    );

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!hasSupabase || !session) return;

    load().catch(e => setError(e.message));

    const channel = supabase
      .channel('admin-orders')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        () => load().catch(() => {})
      )
      .subscribe();

    return () => supabase.removeChannel(channel);
  }, [session]);

  useEffect(() => {
    if (hasSupabase || session) return;

    const timer = setInterval(() => load().catch(() => {}), 5000);

    return () => clearInterval(timer);
  }, [session]);

  const login = async e => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      setError(error.message);
    } else {
      setSession(data.session);
    }

    setLoading(false);
  };

  const updateStatus = async (id, status) => {
    try {
      if (hasSupabase) {
        const { error } = await supabase
          .from('orders')
          .update({ status })
          .eq('id', id);

        if (error) throw error;
      } else {
        writeDemoOrders(
          readDemoOrders().map(o => o.id === id ? { ...o, status } : o)
        );
      }

      await load();
    } catch (e) {
      setError(e.message);
    }
  };

  // Create a PDF bill file for sharing
  const createPdfBillFile = (o) => {
    try {
      const doc = new jsPDF({ unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 15;
      const items = o.order_items || o.items || [];
      const orderNo = o.order_number || o.id || 'Order';
      const total = Number(o.total_amount || 0);
      let y = 60;

      const pdfText = (value) => {
        const text = String(value ?? '');
        if (text.includes('காடை')) return text.replaceAll('காடை', 'Kaadai');
        const ascii = text.replace(/[^\x20-\x7E]/g, '').trim();
        return ascii || 'Menu item';
      };

      const addPageIfNeeded = (needed = 10) => {
        if (y + needed > pageHeight - 18) {
          doc.addPage();
          y = 20;
        }
      };

      // Header
      doc.setFillColor(24, 24, 24);
      doc.rect(0, 0, pageWidth, 43, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(20);
      doc.text("VEERA'S CHILLI CHICKEN", margin, 19);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.text('CUSTOMER ORDER BILL', margin, 29);

      // Order details
      doc.setTextColor(35, 35, 35);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text(`Order No: ${pdfText(orderNo)}`, margin, y);
      y += 8;
      doc.setFont('helvetica', 'normal');
      doc.text(`Customer: ${pdfText(o.customer_name || 'Customer')}`, margin, y);
      y += 7;
      doc.text(`Mobile: ${pdfText(o.phone || '-')}`, margin, y);
      y += 7;
      const orderDate = o.created_at
        ? new Date(o.created_at).toLocaleString('en-IN')
        : new Date().toLocaleString('en-IN');
      doc.text(`Date: ${orderDate}`, margin, y);
      y += 7;
      doc.text(
        `Payment: ${o.payment_method === 'upi' ? 'UPI at counter' : 'Cash at counter'}`,
        margin,
        y
      );
      y += 13;

      // Items table heading
      doc.setFillColor(239, 239, 239);
      doc.rect(margin, y - 5, pageWidth - margin * 2, 10, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text('ITEM', margin + 2, y + 1);
      doc.text('QTY', 125, y + 1);
      doc.text('AMOUNT', pageWidth - margin - 2, y + 1, { align: 'right' });
      y += 12;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);

      if (items.length === 0) {
        doc.text('Order items are not available.', margin + 2, y);
        y += 9;
      } else {
        items.forEach((item) => {

          const itemName = pdfText(item.product_name || item.name || 'Item');
          const qty = Number(item.quantity || 0);
          const unitPrice = Number(item.unit_price ?? item.price ?? 0);
          const lineTotal = qty * unitPrice;
          const nameLines = doc.splitTextToSize(itemName, 90);
          const rowHeight = Math.max(8, nameLines.length * 5 + 3);

          addPageIfNeeded(rowHeight + 2);
          doc.text(nameLines, margin + 2, y);
          doc.text(String(qty), 125, y);
          doc.text(`Rs. ${lineTotal.toFixed(2)}`, pageWidth - margin - 2, y, {
            align: 'right'
          });
          y += rowHeight;
          doc.setDrawColor(225, 225, 225);
          doc.line(margin, y - 2, pageWidth - margin, y - 2);
        });
      }

      addPageIfNeeded(38);
      y += 5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.text('TOTAL', margin + 2, y + 5);
      doc.text(`Rs. ${total.toFixed(2)}`, pageWidth - margin - 2, y + 5, {
        align: 'right'
      });
      y += 17;

      doc.setFontSize(10);
      doc.text(`Order Status: ${pdfText(o.status || 'Received')}`, margin + 2, y);
      y += 12;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.text('Thank you! Visit Again.', margin + 2, y);

      const safeOrderNo = String(orderNo).replace(/[^a-zA-Z0-9_-]/g, '-');
      const pdfBlob = doc.output('blob');
      return new File([pdfBlob], `Veeras-Bill-${safeOrderNo}.pdf`, {
        type: 'application/pdf'
      });
    } catch (err) {
      console.error('PDF bill generation failed:', err);
      setError(err.message || 'Could not generate PDF bill. Please try again.');
      return null;
    }
  };

  // Share the PDF bill through the device share sheet
  const sendBillOnWhatsApp = async (o) => {
    const whatsappNumber = getWhatsAppNumber(o.phone);

    if (!whatsappNumber) {
      setError(
        `Order #${o.order_number}: valid customer mobile number is unavailable.`
      );
      return;
    }

    const items = o.order_items || o.items || [];

    const itemLines = items.map(item => {
      const name = item.product_name || item.name || 'Item';
      const quantity = Number(item.quantity || 0);
      const unitPrice = Number(item.unit_price ?? item.price ?? 0);
      const lineTotal = unitPrice * quantity;

      return `• ${name} x ${quantity} - ${money(lineTotal)}`;
    }).join('\n');

    const message = [
      `🍗 *VEERA'S CHILLI CHICKEN*`,
      `Thank you for your order!`,
      ``,
      `*Order No:* #${o.order_number || o.id}`,
      `*Customer:* ${o.customer_name || 'Customer'}`,
      ``,
      `*ORDER DETAILS*`,
      itemLines || 'Order items',
      ``,
      `*TOTAL: ${money(o.total_amount)}*`,
      `*Payment:* ${o.payment_method === 'upi' ? 'UPI at counter' : 'Cash at counter'}`,
      `*Order Status:* ${o.status || 'Received'}`,
      ``,
      `Thank you! Visit Again.`
    ].join('\n');

    const pdfFile = createPdfBillFile(o);
    if (!pdfFile) return;
    
    // Open the customer's WhatsApp chat
    const whatsappUrl =
      `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
    
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
    
    // Keep existing PDF sharing
    if (navigator.share && navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
      try {
        await navigator.share({
          files: [pdfFile],
          title: `Veera's Chilli Chicken - Bill #${o.order_number || o.id}`,
          text: message
        });
      } catch (err) {
        if (err.name !== 'AbortError') {
          console.error('PDF sharing failed:', err);
          setError(err.message || 'Could not share the PDF. Please try again.');
        }
      }
      return;
    }

    // Fallback for browsers that cannot share files.
    const objectUrl = URL.createObjectURL(pdfFile);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = pdfFile.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
    setError('இந்த browser-ல் PDF share support இல்லை. PDF download ஆகியிருக்கும்; WhatsApp-ல் அதை attachment ஆக manually சேர்க்கவும்.');
  };

  const logout = async () => {
    if (hasSupabase) await supabase.auth.signOut();
    setSession(null);
  };

  const stats = {
    pending: orders.filter(o =>
      ['Received', 'Preparing'].includes(o.status)
    ).length,

    today: orders.filter(o =>
      new Date(o.created_at).toDateString() === new Date().toDateString()
    ).length,

    sales: orders
      .filter(o => o.status !== 'Cancelled')
      .reduce((a, o) => a + Number(o.total_amount || 0), 0)
  };

  if (hasSupabase && !session) {
    return (
      <>
        <Header admin/>

        <main className="admin-login">
          <div className="admin-login-card">
            <span className="eyebrow">VEERA'S STAFF</span>
            <h1>Admin login</h1>
            <p>Sign in to manage incoming orders.</p>

            <form onSubmit={login}>
              <label>
                Email
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                />
              </label>

              <label>
                Password
                <input
                  type="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                />
              </label>

              {error && <p className="error">{error}</p>}

              <button className="primary full" disabled={loading}>
                {loading ? 'Signing in…' : 'Sign in'}
              </button>
            </form>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <Header admin/>

      <main className="admin-page">
        <div className="admin-heading">
          <div>
            <span className="eyebrow">SHOP MANAGEMENT</span>
            <h1>Orders dashboard</h1>
            <p>Manage orders and update kitchen progress.</p>
          </div>

          <div className="admin-tools">
            <button className="secondary" onClick={() => load()}>
              <RefreshCw size={16}/> Refresh
            </button>

            {hasSupabase && (
              <button className="secondary" onClick={logout}>
                <LogOut size={16}/> Logout
              </button>
            )}
          </div>
        </div>

        {!hasSupabase && (
          <div className="demo-alert">
            <b>Demo mode</b> — orders are saved only in this browser.
            Connect Supabase to receive orders from customers' phones.
          </div>
        )}

        {error && <p className="error">{error}</p>}

        <div className="stats-grid">
          <div className="stat-card">
            <span>Active orders</span>
            <b>{stats.pending}</b>
            <small>Received + preparing</small>
          </div>

          <div className="stat-card">
            <span>Today's orders</span>
            <b>{stats.today}</b>
            <small>All statuses</small>
          </div>

          <div className="stat-card">
            <span>Today's sales*</span>
            <b>{money(stats.sales)}</b>
            <small>*Excludes cancelled orders</small>
          </div>
        </div>

        <div className="orders-title">
          <h2><ClipboardList size={21}/> Recent orders</h2>
          <span>{orders.length} orders</span>
        </div>

        {orders.length === 0 ? (
          <div className="empty admin-empty">
            <ShoppingBag size={36}/>
            <h3>No orders yet</h3>
            <p>New customer orders will appear here.</p>
          </div>
        ) : (
          <div className="orders-list">
            {orders.map(o => (
              <article className="order-card" key={o.id}>
                <div className="order-card-top">
                  <div>
                    <span className="order-no">#{o.order_number}</span>
                    <b>{o.customer_name}</b>
                    <small>
                      {o.phone} · {new Date(o.created_at).toLocaleString('en-IN')}
                    </small>
                  </div>

                  <strong>{money(o.total_amount)}</strong>
                </div>

                <div className="order-items">
                  {(o.order_items || o.items || []).map((it, i) => (
                    <span key={i}>
                      {it.product_name || it.name} × {it.quantity}
                    </span>
                  ))}
                </div>

                <div className="order-card-bottom">
                  <span className="payment-tag">
                    {o.payment_method === 'upi' ? 'UPI' : 'Cash'} at counter
                  </span>

                  <select
                    aria-label="Order status"
                    value={o.status}
                    onChange={e => updateStatus(o.id, e.target.value)}
                  >
                    {STATUSES.map(s => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => sendBillOnWhatsApp(o)}
                    disabled={!getWhatsAppNumber(o.phone)}
                    title={
                      !getWhatsAppNumber(o.phone)
                        ? 'Customer mobile number is missing or invalid'
                        : 'Share the PDF bill using WhatsApp or another app'
                    }
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '9px 12px',
                      border: 0,
                      borderRadius: 8,
                      background: '#25D366',
                      color: '#fff',
                      fontWeight: 700,
                      cursor: 'pointer',
                      opacity: getWhatsAppNumber(o.phone) ? 1 : 0.5
                    }}
                  >
                    <MessageCircle size={16}/>
                    WhatsApp Bill
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}

        <p className="admin-footnote">
          Open this dashboard on the shop owner's device at <b>/admin</b>.
        </p>
      </main>
    </>
  );
}

function QRPage() {
  const url = `${window.location.origin}/`;

  return (
    <main className="qr-page">
      <div className="qr-card">
        <div className="brand">
          <span className="brand-mark"><Flame size={22}/></span>
          <span>
            <b>VEERA'S</b>
            <small>CHILLI CHICKEN</small>
          </span>
        </div>

        <span className="eyebrow">SCAN TO ORDER</span>
        <h1>Customer menu QR</h1>
        <p>
          Print this QR code and place it on your food cart.
          Customers can scan it to open the menu.
        </p>

        <div className="qr-wrap">
          <QRCodeSVG value={url} size={230} level="H" includeMargin/>
        </div>

        <code>{url}</code>

        <button className="primary full" onClick={() => window.print()}>
          Print QR code
        </button>

        <a href="/">Open customer menu</a>
      </div>
    </main>
  );
}

export default function App() {
  const path = window.location.pathname;

  if (path === '/admin') return <AdminApp/>;
  if (path === '/qr') return <QRPage/>;

  return <CustomerApp/>;
}