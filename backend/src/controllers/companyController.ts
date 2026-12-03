import bcrypt from "bcryptjs";
import { env } from "cloudflare:workers";
import { CookieOptions } from "express";
import { Connection } from "mongoose";
import otpGenerator from "otp-generator";
import { getCompanyModel } from "../models/companyModel";
import { getUserModel } from "../models/userModel";
import {
  canResendOTP,
  getOTPData,
  saveOTP,
  verifyOTP,
} from "../services/kvService";
import { Handler, StatusCode } from "../types";
import { companySchema } from "../validations/companyValidations";
import { generateAccessAndRefreshToken } from "../services/authService";

export const createCompany: Handler = async (req, res) => {
  try {
    const connection = res.locals.connection as Connection;
    const Company = getCompanyModel(connection);
    const User = getUserModel(connection);
    const parsedCompany = companySchema.safeParse(req.body);
    if (!parsedCompany.success) {
      res.status(StatusCode.InputError).json({
        message: parsedCompany.error.issues[0].message,
        success: false,
      });
      return;
    }
    const { companyEmail, companyName, companyPassword, companySize } =
      parsedCompany.data;
    const isCompanyExists = await Company.findOne({
      $or: [{ companyEmail }, { companyName }],
    });
    if (isCompanyExists) {
      res.status(StatusCode.DocumentExists).json({
        message: "Company with name or email already exists",
        success: false,
      });
      return;
    }
    const newCompany = await Company.create({
      companyEmail,
      companyName,
      companyPassword,
      companySize,
    });
    const newUser = await User.create({
      email: companyEmail,
      password: companyPassword,
      role: "admin",
      username: `Admin@${companyName}`.replace(" ", ""),
      company: newCompany._id,
    });
    const { accessToken, refreshToken } = generateAccessAndRefreshToken(newUser._id.toString(), newUser.username);
    const user = await User.findByIdAndUpdate(newUser._id, {
      $set: { refreshToken },
    })
      .select("-password -refreshToken")
      .populate("company", "-companyPassword");
    const cookieOptions: CookieOptions = {
      sameSite: "none",
      secure: true,
      path: "/",
      maxAge: 24 * 60 * 60 * 1000,
      httpOnly: true,
    };
    res
      .cookie("accessToken", accessToken, cookieOptions)
      .cookie("refreshToken", refreshToken, cookieOptions)
      .status(StatusCode.Created)
      .json({
        message: "Company created successfully",
        company: newCompany,
        user,
        success: true,
      });
    return;
  } catch (error) {
    res.status(StatusCode.ServerError).json({
      message: "Something went wrong from our side",
      success: false,
      error,
    });
    return;
  }
};
export const createCompanySendOTP: Handler = async (req, res) => {
  try {
    const Company = getCompanyModel(res.locals.connection as Connection);
    const parsedCompany = companySchema.safeParse(req.body);
    if (!parsedCompany.success) {
      res.status(StatusCode.InputError).json({
        message: parsedCompany.error.issues[0].message,
        success: false,
      });
      return;
    }
    const { companyEmail, companyName, companyPassword, companySize } =
      parsedCompany.data;
    const isCompanyExists = await Company.findOne({
      $or: [{ companyEmail }, { companyName }],
    });
    if (isCompanyExists) {
      res.status(StatusCode.DocumentExists).json({
        message: "Company with name or email already exists",
        success: false,
      });
      return;
    }
    const isOTPExists = await getOTPData(companyEmail);
    const canResend = await canResendOTP(companyEmail);
    let otp: string;
    if (isOTPExists && !canResend && isOTPExists.otp) {
      otp = isOTPExists.otp;
    } else
      otp = otpGenerator.generate(6, {
        lowerCaseAlphabets: false,
        upperCaseAlphabets: false,
        specialChars: false,
      });
    await saveOTP(companyEmail, {
      companyEmail,
      companyName,
      companyPassword: await bcrypt.hash(companyPassword, 10),
      companySize,
      otpType: "signup",
      subject: "OTP for user signup",
      otp: bcrypt.hashSync(otp, 10),
    });

    // await emailQueue.add("send-otp", {
    //   email: companyEmail,
    //   otp,
    //   subject: "OTP for user signup",
    //   username: `Admin@${companyName}`.replace(" ", ""),
    // });
    await env.shiftboard_mailer_queue.send(companyEmail);
    const cookieOptions: CookieOptions = {
      httpOnly: true,
      secure: true,
      sameSite: "none",
      path: "/",
      maxAge: 20 * 60000, // 20 minutes
    };
    res
      .cookie("otp_data", { type: "signup", companyEmail }, cookieOptions)
      .status(StatusCode.Success)
      .json({ message: "OTP sent successfully" });
    return;
  } catch (error) {
    res.status(StatusCode.ServerError).json({
      message: "Something went wrong from our side",
      success: false,
      error,
    });
    return;
  }
};
export const createCompanyOTPVerification: Handler = async (
  req,
  res,
): Promise<void> => {
  try {
    const connection = res.locals.connection as Connection;
    const Company = getCompanyModel(connection);
    const User = getUserModel(connection);
    const parsedOTP = req.body.OTP;
    if (!parsedOTP) {
      res.status(StatusCode.NotFound).json({ message: "OTP not found" });
      return;
    }
    const { companyEmail } = req.cookies.otp_data;
    const IsOtpExists = await verifyOTP(
      companyEmail,
      parsedOTP.toString(),
      "signup",
    );
    if (!IsOtpExists) {
      res.status(StatusCode.NotFound).json({
        message: "Invalid OTP",
      });
      return;
    }
    const newCompany = await Company.create({
      companyEmail,
      companyName: IsOtpExists.companyName,
      companyPassword: IsOtpExists.companyPassword,
      companySize: IsOtpExists.companySize,
    });
    const newUser = await User.create({
      username: `Admin@${IsOtpExists.companyName}`.replace(" ", ""),
      company: newCompany._id,
      email: companyEmail,
      password: IsOtpExists.companyPassword,
      role: "admin",
    });
    const { accessToken, refreshToken } =
      generateAccessAndRefreshToken(newUser._id.toString(), newUser.username);
    const user = await User.findByIdAndUpdate(newUser._id, {
      $set: { refreshToken },
    })
      .select("-password -refreshToken")
      .populate("company", "-companyPassword");
    const cookieOptions: CookieOptions = {
      sameSite: "none",
      secure: true,
      path: "/",
      maxAge: 24 * 60 * 60 * 1000,
      httpOnly: true,
    };
    res
      .cookie("accessToken", accessToken, cookieOptions)
      .cookie("refreshToken", refreshToken, cookieOptions)
      .status(StatusCode.Created)
      .json({
        message: "Company created successfully",
        company: newCompany,
        user,
        success: true,
      });
    return;
  } catch (err: any) {
    res.status(StatusCode.ServerError).json({
      message: err.message || "Something went wrong from our side",
      err,
    });
    return;
  }
};
