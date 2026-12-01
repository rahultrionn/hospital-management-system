import nodemailer from "nodemailer";

export const isEmailConfigured = () => Boolean(process.env.EMAIL_USER && process.env.EMAIL_PASSWORD);

export const sendEmail = async ({to, subject, html}) => {
  try {
    if (!isEmailConfigured()) throw new Error("Email delivery is not configured");
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASSWORD,
      },
    });
    await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to,
      subject,
      html,
    })
  } catch (error) {
    throw new Error("Failed to send email");
  }
}
