import { Menu, Plus, Search, Users as UsersIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "../components/Button";
import { EmployeeCard } from "../components/EmployeeCard";
import { useAppDispatch, useAppSelector } from "../hooks";
import { useLoginMutation } from "../queries/authQueries";
import {
  useEmployeeMutation,
  useEmployeeQuery,
} from "../queries/employeeQueries";
import { getEmployee } from "../store/employeeSlice";
import { toggleSidebar } from "../store/sidebarSlice";
import { type Department, type User } from "../types";
import { setCredentials } from "../store/userSlice";

export const Employees = () => {
  const [search, setSearch] = useState("");
  const { user } = useAppSelector((state) => state.user);
  const {
    data: employeesData,
    isLoading,
    isSuccess,
    isError,
    error,
    refetch,
  } = useEmployeeQuery(
    typeof user?.company == "object" ? user.company._id : "",
    search,
  );
  const employeeMutation = useEmployeeMutation();
  const { employees } = useAppSelector((state) => state.employees);
  const { departments } = useAppSelector((state) => state.departments);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const RefTokenMutation = useLoginMutation();
  useEffect(() => {
    if (isError && error.status == 401) {
      RefTokenMutation.mutate(
        { endpoint: "refreshaccesstoken", method: "POST" },
        {
          onError: () => {
            dispatch(setCredentials({user:null,isAuthorized:false}))
            navigate("/login");
          },
          onSuccess: () => {
            refetch();
          },
        }
      );
    }
  }, [isError, error]);
  useEffect(() => {
    if (isSuccess) {
      dispatch(getEmployee(employeesData));
    }
  }, [isSuccess, employeesData]);

  const handleDelete = (id: string) => {
    if (confirm("Are you sure you want to delete this employee?")) {
      employeeMutation.mutate({ endpoint: `delete/${id}`, method: "DELETE" });
    }
  };

  const getDepartmentName = (dept: string | Department | undefined) => {
    if (!dept) return "N/A";
    if (typeof dept === "object") return dept.departmentName;
    const department = departments.find((d: Department) => d._id === dept);
    return department?.departmentName || "N/A";
  };

  return (
    <div className="md:p-8 p-4">
      <div className="bg-slate-50 sticky top-0 z-20 py-4">
        <div className="mb-5 flex justify-between">
          <div className="">
            <h1 className="text-3xl font-bold text-slate-900 mb-2">
              Employees
            </h1>
            <p className="text-slate-600">Manage your workforce</p>
          </div>
          <Menu
            className="mt-2 md:hidden"
            onClick={() => {
              dispatch(toggleSidebar());
            }}
          />
        </div>

        <Button
          text="Add Employee"
          varient="primary"
          startIcon={<Plus className="w-4 h-4" />}
          onClick={() => navigate("/dashboard/employees/create")}
          classes="mb-2"
        />
        <div className="relative mt-3 max-w-md">
          <Search
            aria-hidden="true"
            className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          />
          <input
            aria-label="Search employees"
            autoComplete="off"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-10 pr-4 text-slate-900 placeholder:text-slate-400 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-slate-500"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name, email, or employee code"
            type="search"
            value={search}
          />
        </div>
      </div>

      {isLoading ? (
        <div className="text-center py-12 text-slate-600">
          Loading employees...
        </div>
      ) : employees.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-xl border border-slate-200">
          <UsersIcon className="w-12 h-12 text-slate-300 mx-auto mb-4" />
          <p className="text-slate-600">No employees found</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {employees.map((employee: User) => (
            <EmployeeCard
              code={employee.employeeCode}
              department={employee.department}
              email={employee.email}
              getDepartmentName={getDepartmentName}
              handleDelete={handleDelete}
              id={employee._id}
              name={employee.username}
              role={employee.role}
              key={employee._id}
            />
          ))}
        </div>
      )}
    </div>
  );
};
