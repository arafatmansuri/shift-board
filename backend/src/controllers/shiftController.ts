import { Connection, Types } from "mongoose";
import { getCompanyModel } from "../models/companyModel";
import { getShiftModel } from "../models/shiftModel";
import { getUserModel } from "../models/userModel";
import {
  calculateDuration,
  timeToMinutes,
} from "../services/calculateShiftDuration";
import { Handler, StatusCode } from "../types";
import { shiftSchema } from "../validations/shiftValidations";

const selectionSortShifts = <T extends { durationMinutes: number }>(
  shifts: T[],
  direction: "asc" | "desc",
): T[] => {
  for (let index = 0; index < shifts.length - 1; index += 1) {
    let selectedIndex = index;
    for (let candidate = index + 1; candidate < shifts.length; candidate += 1) {
      const selectedDuration = shifts[selectedIndex].durationMinutes;
      const candidateDuration = shifts[candidate].durationMinutes;
      const candidateComesFirst =
        direction === "asc"
          ? candidateDuration < selectedDuration
          : candidateDuration > selectedDuration;

      if (candidateComesFirst) {
        selectedIndex = candidate;
      }
    }

    if (selectedIndex !== index) {
      [shifts[index], shifts[selectedIndex]] = [
        shifts[selectedIndex],
        shifts[index],
      ];
    }
  }

  return shifts;
};

export const createShift: Handler = async (req, res) => {
  try {
    const connection = res.locals.connection as Connection;
    const Company = getCompanyModel(connection);
    const Shift = getShiftModel(connection);
    const User = getUserModel(connection);
    const shiftParse = shiftSchema.safeParse(req.body);
    const userEmail = req.email;
    if (!shiftParse.success) {
      res.status(StatusCode.InputError).json({
        message: shiftParse.error.issues[0].message || "Invalid shift data",
        success: false,
      });
      return;
    }
    const { date, employeeId, endTime, startTime } = shiftParse.data;
    const company = await Company.findOne({ companyEmail: userEmail });
    if (!company) {
      res
        .status(StatusCode.NotFound)
        .json({ message: "Company not found", success: false });
      return;
    }
    const employee = await User.findById(employeeId);
    if (!employee) {
      res
        .status(StatusCode.NotFound)
        .json({ message: "employee not found", success: false });
      return;
    }
    const shiftDuration = calculateDuration(startTime, endTime);
    if (!Number.isFinite(shiftDuration) || shiftDuration < 240) {
      res.status(StatusCode.InputError).json({
        message: "Shift must be at least 4 hours and have valid times",
        success: false,
      });
      return;
    }
    const employeeShifts = await Shift.find({
      employeeId: employee._id,
    });
    const hasShiftOnSameDate = employeeShifts.filter((s) => {
      const existingshiftDate = new Date(s.date);
      const currentShiftDate = new Date(date);
      if (existingshiftDate.getDate() == currentShiftDate.getDate()) {
        return true;
      }
      return false;
    });
    if (hasShiftOnSameDate) {
      const currentStartTime = timeToMinutes(startTime);
      const currentEndTime = timeToMinutes(endTime);
      for (const shift of hasShiftOnSameDate) {
        const shiftStartTime = timeToMinutes(shift.startTime || "");
        const shiftEndTime = timeToMinutes(shift.endTime || "");
        if (
          !(
            currentStartTime >= shiftEndTime || currentEndTime <= shiftStartTime
          )
        ) {
          res.status(StatusCode.InputError).json({
            message: "Employee has overlapping shift on this date",
            success: false,
          });
          return;
        }
      }
    }
    const shift = await Shift.create({
      date,
      startTime,
      endTime,
      durationMinutes: shiftDuration,
      employeeId: employee._id,
      company: company._id,
    });
    res.status(StatusCode.Created).json({
      message: "Shift created successfully",
      success: true,
      shift,
    });
    return;
  } catch (error: any) {
    res.status(StatusCode.ServerError).json({
      message: error.message || "Something went wrong from our side",
      success: false,
    });
    return;
  }
};
export const deleteShift: Handler = async (req, res) => {
  try {
    const Shift = getShiftModel(res.locals.connection as Connection);
    const id = req.params.id;
    const shift = await Shift.findByIdAndDelete(id);
    if (!shift) {
      res
        .status(StatusCode.NotFound)
        .json({ message: "shift not found", success: false });
      return;
    }
    res.status(StatusCode.Success).json({
      message: "Shift deleted successfully",
      success: true,
    });
    return;
  } catch (error) {
    res.status(StatusCode.ServerError).json({
      message: "Something went wrong from our side",
      success: false,
    });
    return;
  }
};
export const updateShift: Handler = async (req, res) => {
  try {
    const connection = res.locals.connection as Connection;
    const Shift = getShiftModel(connection);
    const User = getUserModel(connection);
    const id = req.params.id;
    const shiftParse = shiftSchema.safeParse(req.body);
    if (!shiftParse.success) {
      res.status(StatusCode.InputError).json({
        message: shiftParse.error.issues[0].message || "Invalid shift data",
        success: false,
      });
      return;
    }
    const { date, employeeId, endTime, startTime } = shiftParse.data;
    const employee = await User.findById(employeeId);
    if (!employee) {
      res
        .status(StatusCode.NotFound)
        .json({ message: "employee not found", success: false });
      return;
    }
    const shiftDuration = calculateDuration(startTime, endTime);
    if (!Number.isFinite(shiftDuration) || shiftDuration < 240) {
      res.status(StatusCode.InputError).json({
        message: "Shift must be at least 4 hours and have valid times",
        success: false,
      });
      return;
    }
    const employeeShifts = await Shift.find({
      employeeId: employee._id,
    });
    const hasShiftOnSameDate = employeeShifts.filter((s) => {
      const existingshiftDate = new Date(s.date);
      const currentShiftDate = new Date(date);
      if (existingshiftDate.getDate() == currentShiftDate.getDate()) {
        return true;
      }
      return false;
    });
    if (hasShiftOnSameDate) {
      const currentStartTime = timeToMinutes(startTime);
      const currentEndTime = timeToMinutes(endTime);
      for (const shift of hasShiftOnSameDate) {
        const shiftStartTime = timeToMinutes(shift.startTime || "");
        const shiftEndTime = timeToMinutes(shift.endTime || "");
        if (
          !(
            currentStartTime >= shiftEndTime || currentEndTime <= shiftStartTime
          )
        ) {
          res.status(StatusCode.InputError).json({
            message: "Employee has overlapping shift on this date",
            success: false,
          });
          return;
        }
      }
    }
    const shift = await Shift.findByIdAndUpdate(
      id,
      {
        $set: {
          date,
          startTime,
          endTime,
          durationMinutes: shiftDuration,
          employeeId: employee._id,
        },
      },
      { new: true },
    ).populate("employeeId");
    res.status(StatusCode.Created).json({
      message: "Shift created successfully",
      success: true,
      shift,
    });
    return;
  } catch (error) {
    res.status(StatusCode.ServerError).json({
      message: "Something went wrong from our side",
      success: false,
    });
    return;
  }
};
export const getAllShifts: Handler = async (req, res) => {
  try {
    const connection = res.locals.connection as Connection;
    const Company = getCompanyModel(connection);
    const Shift = getShiftModel(connection);
    const { employee, date, sortOrder } = req.query;
    if (
      sortOrder !== undefined &&
      sortOrder !== "asc" &&
      sortOrder !== "desc"
    ) {
      res.status(StatusCode.InputError).json({
        message: "sortOrder must be asc or desc",
        success: false,
      });
      return;
    }

    const companyId = new Types.ObjectId(req.params.companyId as string);
    const company = await Company.findById(companyId);
    if (!company) {
      res
        .status(StatusCode.NotFound)
        .json({ message: "Company not found", success: false });
      return;
    }
    let shifts = await Shift.find({ company: company._id }).populate(
      "employeeId",
    );
    if (employee && !date) {
      shifts = await Shift.find({
        employeeId: new Types.ObjectId(employee as string),
        company: company._id,
      }).populate("employeeId");
    } else if (!employee && date) {
      shifts = (
        await Shift.find({ company: company._id }).populate("employeeId")
      ).filter((s) => {
        const existingshiftDate = new Date(s.date);
        const currentDate = new Date(date as string);
        if (existingshiftDate.getDate() == currentDate.getDate()) {
          return true;
        }
        return false;
      });
    } else if (employee && date) {
      shifts = (
        await Shift.find({
          employeeId: new Types.ObjectId(employee as string),
          company: company._id,
        }).populate("employeeId")
      ).filter((s) => {
        const existingshiftDate = new Date(s.date);
        const currentDate = new Date(date as string);
        if (existingshiftDate.getDate() == currentDate.getDate()) {
          return true;
        }
        return false;
      });
    }

    if (sortOrder === "asc" || sortOrder === "desc") {
      for (const shift of shifts) {
        if (typeof shift.durationMinutes !== "number") {
          const durationMinutes = calculateDuration(
            shift.startTime || "",
            shift.endTime || "",
          );
          if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
            res.status(StatusCode.ServerError).json({
              message: "Cannot sort shifts because a shift has invalid time data",
              success: false,
            });
            return;
          }
          shift.durationMinutes = durationMinutes;
        }
      }

      shifts = selectionSortShifts(shifts, sortOrder);
    }

    res
      .status(StatusCode.Success)
      .json({ message: "shifts fetched successfully", success: true, shifts });
    return;
  } catch (error: any) {
    res.status(StatusCode.ServerError).json({
      message: error.message || "Something went wrong from our side",
      success: false,
    });
    return;
  }
};
export const getEmployeeShifts: Handler = async (req, res) => {
  try {
    const Shift = getShiftModel(res.locals.connection as Connection);
    const id = req._id;
    let shifts = await Shift.find({ employeeId: id });
    res
      .status(StatusCode.Success)
      .json({ message: "shifts fetched successfully", success: true, shifts });
    return;
  } catch (error) {
    res.status(StatusCode.ServerError).json({
      message: "Something went wrong from our side",
      success: false,
    });
    return;
  }
};
