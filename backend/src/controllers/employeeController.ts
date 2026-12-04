import { Connection, Types } from "mongoose";
import { getCompanyModel } from "../models/companyModel";
import { getDepartmentModel } from "../models/departmentModel";
import { getUserModel } from "../models/userModel";
import { Handler, StatusCode } from "../types";
import { employeeSchema } from "../validations/employeeValidations";

export const createEmployee: Handler = async (req, res) => {
  try {
    const connection = res.locals.connection as Connection;
    const Company = getCompanyModel(connection);
    const Department = getDepartmentModel(connection);
    const User = getUserModel(connection);
    const parsedEmployee = employeeSchema.safeParse(req.body);
    const userEmail = req.email;
    if (!parsedEmployee.success) {
      res.status(StatusCode.InputError).json({
        message: parsedEmployee.error.issues[0].message,
        success: false,
      });
      return;
    }
    const { email, employeeCode, password, username } = parsedEmployee.data;
    const company = await Company.findOne({ companyEmail: userEmail });
    if (!company) {
      res
        .status(StatusCode.NotFound)
        .json({ message: "Company not found", success: false });
      return;
    }
    const IsEmailExists = await User.findOne({ email });
    if (IsEmailExists) {
      res.status(StatusCode.InputError).json({
        message: "Employee already exists with this email",
        success: false,
      });
      return;
    }
    const department = await Department.findById(
      parsedEmployee.data.department,
    );
    if (!department) {
      res
        .status(StatusCode.NotFound)
        .json({ message: "Department not found", success: false });
      return;
    }
    let employee;
    try {
      employee = await User.create({
        department: department._id,
        email,
        employeeCode,
        password,
        role: "employee",
        username,
        company: company._id,
      });
    } catch (err: any) {
      if (err?.code === 11000) {
        res.status(StatusCode.InputError).json({
          message: "Employee already exists",
          success: false,
          error: err,
        });
        return;
      }
    }
    res.status(StatusCode.Created).json({
      message: "Employee created sucessfully",
      success: true,
      employee,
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
export const getAllEmployee: Handler = async (req, res) => {
  try {
    const connection = res.locals.connection as Connection;
    const Company = getCompanyModel(connection);
    const User = getUserModel(connection);
    const Department = getDepartmentModel(connection);
    const search = req.query.search;

    if (search !== undefined && typeof search !== "string") {
      res.status(StatusCode.InputError).json({
        message: "Provide a single search value",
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
    let employees = await User.find({
      role: "employee",
      company: companyId,
    }).populate("department");

    if (typeof search === "string" && search.trim()) {
      const searchTerm = search.trim().toLowerCase();
      const matchingEmployees: typeof employees = [];

      for (const employee of employees) {
        const matchesSearch = [
          employee.username,
          employee.email,
          employee.employeeCode,
        ].some((value) => value?.toLowerCase().includes(searchTerm));

        if (matchesSearch) {
          matchingEmployees.push(employee);
        }
      }

      employees = matchingEmployees;
    }

    res.status(StatusCode.Success).json({
      message: "Employee details fetched sucessfully",
      success: true,
      employees,
    });
    return;
  } catch (error) {
    console.log(error);
    res.status(StatusCode.ServerError).json({
      message: "Something went wrong from our side",
      success: false,
    });
    return;
  }
};

export const deleteEmployee: Handler = async (req, res) => {
  try {
    const User = getUserModel(res.locals.connection as Connection);
    const id = req.params.id as string;
    const employee = await User.findByIdAndDelete(id);
    if (!employee) {
      res.status(StatusCode.NotFound).json({
        message: "Employee not found",
        success: false,
      });
      return;
    }
    res.status(StatusCode.Success).json({
      message: "Employee details fetched sucessfully",
      success: true,
      employee,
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
