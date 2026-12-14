const nodemailer = require('nodemailer');
const { escapeHtml } = require('./htmlEscape');

const createTransporter = () => {
    return nodemailer.createTransport({
        service: 'gmail',
        auth: {
            user: process.env.EMAIL_USER,   
            pass: process.env.EMAIL_PASS    
        }
    });
};

const emailWrapper = (content) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0; padding:0; background:#f8f0fb; font-family:'Poppins',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f8f0fb; padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0"
               style="background:white; border-radius:16px; overflow:hidden;
                      box-shadow:0 4px 20px rgba(0,0,0,0.08); max-width:600px; width:100%;">

          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#ff85a2,#ffb7c5);
                       padding:30px 40px; text-align:center;">
              <h1 style="margin:0; color:white; font-size:28px; font-weight:700;
                         letter-spacing:1px;">
                ☁️ CloudBake
              </h1>
              <p style="margin:6px 0 0; color:rgba(255,255,255,0.9); font-size:14px;">
                Heavenly pastries, delivered to you
              </p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:36px 40px;">
              ${content}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:#fdf2ff; padding:20px 40px; text-align:center;
                       border-top:1px solid #f0e0f5;">
              <p style="margin:0; color:#aaa; font-size:12px; line-height:1.6;">
                © 2024 CloudBake · All rights reserved<br>
                <span style="color:#ffb7c5;">This is an automated email — please do not reply.</span>
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

const emailButton = (text, url) => `
  <div style="text-align:center; margin:28px 0 8px;">
    <a href="${url}"
       style="background:linear-gradient(135deg,#ff85a2,#ffb7c5);
              color:white; text-decoration:none; padding:14px 36px;
              border-radius:30px; font-weight:700; font-size:15px;
              display:inline-block; box-shadow:0 4px 14px rgba(255,133,162,0.35);">
      ${text}
    </a>
  </div>`;

const infoRow = (label, value) => `
  <tr>
    <td style="padding:10px 0; color:#888; font-size:14px; width:40%;
               border-bottom:1px solid #f5f5f5;">${escapeHtml(label)}</td>
    <td style="padding:10px 0; color:#333; font-weight:600; font-size:14px;
               border-bottom:1px solid #f5f5f5;">${escapeHtml(value)}</td>
  </tr>`;

const sendOrderConfirmationEmail = async ({ to, name, orderId, items, total, paymentMethod, address }) => {
    const transporter = createTransporter();

    const itemRows = items.map(item => `
      <tr>
        <td style="padding:12px 0; font-size:14px; color:#333;
                   border-bottom:1px solid #f9f9f9;">
          ${escapeHtml(item.name)}
        </td>
        <td style="padding:12px 0; font-size:14px; color:#888;
                   text-align:center; border-bottom:1px solid #f9f9f9;">
          ×${Number(item.qty || item.quantity || 1)}
        </td>
        <td style="padding:12px 0; font-size:14px; font-weight:600; color:#ff85a2;
                   text-align:right; border-bottom:1px solid #f9f9f9;">
          NPR ${(Number(item.qty || item.quantity || 1) * Number(item.price || 0)).toFixed(0)}
        </td>
      </tr>`).join('');

    const html = emailWrapper(`
      <h2 style="margin:0 0 6px; color:#333; font-size:22px;">
        🎉 Order Confirmed!
      </h2>
      <p style="color:#888; margin:0 0 24px; font-size:15px;">
        Hi <strong style="color:#333;">${escapeHtml(name)}</strong>, your order has been received
        and we're already getting the oven ready!
      </p>

      <!-- Order details -->
      <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
        ${infoRow('Order ID',        '#' + String(orderId).slice(-8).toUpperCase())}
        ${infoRow('Payment Method',  paymentMethod)}
        ${infoRow('Delivery Address',address)}
        ${infoRow('Estimated Time',  '30 – 45 minutes')}
      </table>

      <!-- Items -->
      <h3 style="margin:0 0 12px; color:#333; font-size:16px;">Your Items</h3>
      <table width="100%" cellpadding="0" cellspacing="0"
             style="border-top:2px solid #f0f0f0; margin-bottom:16px;">
        ${itemRows}
        <tr>
          <td colspan="2" style="padding:14px 0; font-size:15px; font-weight:700; color:#333;">
            Total
          </td>
          <td style="padding:14px 0; font-size:18px; font-weight:700; color:#ff85a2;
                     text-align:right;">
            NPR ${Number(total || 0).toFixed(0)}
          </td>
        </tr>
      </table>

      <p style="color:#888; font-size:14px; line-height:1.6; margin:0 0 4px;">
        We'll send you another email once your order is out for delivery.
        Thank you for choosing CloudBake! 🍰
      </p>
    `);

    await transporter.sendMail({
        from:    `"CloudBake 🍰" <${process.env.EMAIL_USER}>`,
        to,
        subject: `✅ Order Confirmed — #${String(orderId).slice(-8).toUpperCase()} | CloudBake`,
        html
    });

    console.log(`Order confirmation email sent to ${to}`);
};

const sendWelcomeEmail = async ({ to, name }) => {
    const transporter = createTransporter();

    const html = emailWrapper(`
      <h2 style="margin:0 0 6px; color:#333; font-size:22px;">
        Welcome to CloudBake! 🎂
      </h2>
      <p style="color:#888; margin:0 0 20px; font-size:15px;">
        Hi <strong style="color:#333;">${escapeHtml(name)}</strong> — we're thrilled to have you on board.
        Your account is all set and you're ready to start ordering.
      </p>

      <div style="background:#fdf2ff; border-radius:12px; padding:20px 24px; margin:0 0 24px;">
        <h3 style="margin:0 0 12px; color:#d11aff; font-size:15px;">
          🏅 You've already earned 10 Loyalty Points!
        </h3>
        <p style="margin:0; color:#666; font-size:14px; line-height:1.6;">
          Earn 1 point per NPR 10 spent as you order and unlock <strong>Silver</strong> (500 pts),
          <strong>Gold</strong> (1,500 pts), and <strong>Platinum</strong> (3,000 pts) tiers.
        </p>
      </div>

      ${emailButton('Start Ordering', `${process.env.FRONTEND_URL || 'http://localhost:5000'}/menu.html`)}

      <p style="color:#bbb; font-size:12px; text-align:center; margin:16px 0 0;">
        If you didn't create this account, you can safely ignore this email.
      </p>
    `);

    await transporter.sendMail({
        from:    `"CloudBake 🍰" <${process.env.EMAIL_USER}>`,
        to,
        subject: '🎉 Welcome to CloudBake — Your Account is Ready!',
        html
    });

    console.log(`Welcome email sent to ${to}`);
};


const sendLoginNotificationEmail = async ({ to, name, time, browser }) => {
    const transporter = createTransporter();

    const html = emailWrapper(`
      <h2 style="margin:0 0 6px; color:#333; font-size:22px;">
        🔐 New Login Detected
      </h2>
      <p style="color:#888; margin:0 0 24px; font-size:15px;">
        Hi <strong style="color:#333;">${escapeHtml(name)}</strong>, we noticed a new sign-in
        to your CloudBake account.
      </p>

      <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
        ${infoRow('Time',    time)}
        ${infoRow('Browser', browser || 'Unknown')}
      </table>

      <div style="background:#fff8f0; border-left:4px solid #ffb347; border-radius:8px;
                  padding:16px 20px; margin-bottom:20px;">
        <p style="margin:0; color:#666; font-size:14px; line-height:1.6;">
          <strong>Wasn't you?</strong> Please change your password immediately and
          contact our support team.
        </p>
      </div>

      ${emailButton('Go to My Account', `${process.env.FRONTEND_URL || 'http://localhost:5000'}/account.html`)}
    `);

    await transporter.sendMail({
        from:    `"CloudBake 🍰" <${process.env.EMAIL_USER}>`,
        to,
        subject: '🔐 New Login to Your CloudBake Account',
        html
    });

    console.log(`Login notification email sent to ${to}`);
};

const sendEnquiryReply = async ({ to, name, originalMessage, replyMessage }) => {
    const transporter = createTransporter();

    const html = emailWrapper(`
      <h2 style="margin:0 0 6px; color:#333; font-size:22px;">
        📨 Reply to Your Enquiry
      </h2>
      <p style="color:#888; margin:0 0 20px; font-size:15px;">
        Hi <strong style="color:#333;">${escapeHtml(name)}</strong>, our team has responded
        to your message.
      </p>

      <div style="background:#f9f9f9; border-radius:12px; padding:20px 24px; margin:0 0 16px;">
        <p style="margin:0 0 6px; font-size:13px; color:#aaa; text-transform:uppercase;
                  letter-spacing:0.5px;">Your original message</p>
        <p style="margin:0; font-size:14px; color:#666; line-height:1.7;">${escapeHtml(originalMessage)}</p>
      </div>

      <div style="background:#f0fff4; border-left:4px solid #2ecc71; border-radius:8px;
                  padding:16px 20px; margin-bottom:20px;">
        <p style="margin:0 0 6px; font-size:13px; color:#aaa; text-transform:uppercase;
                  letter-spacing:0.5px;">Our Reply</p>
        <p style="margin:0; font-size:15px; color:#333; line-height:1.7;">${escapeHtml(replyMessage)}</p>
      </div>

      <p style="color:#888; font-size:14px; line-height:1.6; margin:0;">
        Need more help? Simply reply to this email or visit our
        <a href="${process.env.FRONTEND_URL || 'http://localhost:5000'}/contact.html"
           style="color:#ff85a2;">Contact Page</a>.
      </p>
    `);

    await transporter.sendMail({
        from:    `"CloudBake Support" <${process.env.EMAIL_USER}>`,
        to,
        subject: `📨 Reply to Your Enquiry | CloudBake`,
        html
    });

    console.log(`Enquiry reply email sent to ${to}`);
};

const sendPromoBlast = async ({ to, promoCode, discountPercentage, expirationDate }) => {
    const transporter = createTransporter();
    const expiry = new Date(expirationDate).toLocaleDateString('en-US', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    });

    const html = emailWrapper(`
      <h2 style="margin:0 0 6px; color:#333; font-size:22px;">
        🎉 Exclusive Offer Just For You!
      </h2>
      <p style="color:#888; margin:0 0 24px; font-size:15px;">
        We've got a sweet deal waiting for you at CloudBake.
      </p>

      <div style="background:linear-gradient(135deg,#fff0f7,#fdf2ff);
                  border-radius:12px; padding:24px; text-align:center; margin:0 0 24px;
                  border:2px dashed #ff85a2;">
        <p style="margin:0 0 6px; color:#888; font-size:13px; text-transform:uppercase;
                  letter-spacing:1px;">Use Code</p>
        <h2 style="margin:0 0 8px; color:#ff85a2; font-size:32px; letter-spacing:3px;">
          ${escapeHtml(promoCode)}
        </h2>
        <p style="margin:0; color:#333; font-size:18px; font-weight:700;">
          ${Number(discountPercentage)}% OFF your next order!
        </p>
        <p style="margin:8px 0 0; color:#999; font-size:13px;">
          Valid until ${expiry}
        </p>
      </div>

      ${emailButton('Shop Now', `${process.env.FRONTEND_URL || 'http://localhost:5000'}/menu.html`)}

      <p style="color:#bbb; font-size:12px; text-align:center; margin:16px 0 0;">
        You're receiving this because you're a valued CloudBake member.
      </p>
    `);

    await transporter.sendMail({
        from:    `"CloudBake 🍰" <${process.env.EMAIL_USER}>`,
        to,
        subject: `🎉 ${discountPercentage}% OFF — Use Code ${promoCode} | CloudBake`,
        html
    });

    console.log(`Promo blast email sent to ${to}`);
};

const sendCustomOrderEmail = async ({
    to, customerName, orderId, flavor, size, layers, tiers, icing, fillings, extras, finalPrice, status, isStatusUpdate
}) => {
    const transporter = createTransporter();
    const shortId = String(orderId).slice(-6).toUpperCase();
    const heading = isStatusUpdate
        ? `Custom Cake Request #${shortId}: ${status}`
        : `Custom Cake Request #${shortId} Received`;
    const leadText = isStatusUpdate
        ? status === 'Confirmed'
            ? 'Great news — our bakers have confirmed your custom cake design and added it to our baking schedule.'
            : `Your custom cake request status has been updated to ${status}.`
        : 'Thank you for designing a custom cake with CloudBake! Our cake specialists have received your specifications and will contact you shortly to finalize delivery.';

    const html = emailWrapper(`
      <h2 style="margin:0 0 6px; color:#333; font-size:22px;">
        🎂 ${escapeHtml(heading)}
      </h2>
      <p style="color:#888; margin:0 0 22px; font-size:15px;">
        Hi <strong style="color:#333;">${escapeHtml(customerName)}</strong>, ${escapeHtml(leadText)}
      </p>

      <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
        ${infoRow('Request ID', '#' + shortId)}
        ${infoRow('Status', status || 'Pending')}
        ${infoRow('Cake Base', flavor || 'Not specified')}
        ${infoRow('Size & Tiers', `${size || '8"'}, ${tiers || '1'} Tier(s), ${layers || '2'} Layers`)}
        ${infoRow('Icing', icing || 'Not specified')}
        ${fillings ? infoRow('Fillings', fillings) : ''}
        ${extras ? infoRow('Extras', extras) : ''}
        ${infoRow('Estimated Total (incl. 8% tax)', `NPR ${Number(finalPrice || 0).toFixed(0)}`)}
      </table>

      ${emailButton('View Account & Requests', `${process.env.FRONTEND_URL || 'http://localhost:5000'}/account.html?tab=orders`)}
    `);

    await transporter.sendMail({
        from: `"CloudBake 🍰" <${process.env.EMAIL_USER}>`,
        to,
        subject: isStatusUpdate
            ? `🎂 Custom Cake #${shortId} ${status} | CloudBake`
            : `🎂 Custom Cake Request #${shortId} Received | CloudBake`,
        html
    });
};

module.exports = {
    sendOrderConfirmationEmail,
    sendWelcomeEmail,
    sendLoginNotificationEmail,
    sendEnquiryReply,
    sendPromoBlast,
    sendCustomOrderEmail
};