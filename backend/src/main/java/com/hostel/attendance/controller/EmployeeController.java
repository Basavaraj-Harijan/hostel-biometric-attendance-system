package com.hostel.attendance.controller;

import com.hostel.attendance.model.Employee;
import com.hostel.attendance.repository.EmployeeRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/employees")
@CrossOrigin(origins = "*")
public class EmployeeController {

    private final EmployeeRepository employeeRepo;

    public EmployeeController(EmployeeRepository employeeRepo) {
        this.employeeRepo = employeeRepo;
    }

    @GetMapping
    public List<Employee> getAllEmployees() {
        return employeeRepo.findAll();
    }

    @PostMapping
    public ResponseEntity<Employee> registerEmployee(@RequestBody Employee employee) {
        employee.setId(null); // MySQL ತಾನಾಗಿಯೇ 1, 2, 3... Auto-Increment ಕೊಡುತ್ತದೆ
        if (employee.getStatus() == null || employee.getStatus().isEmpty()) {
            employee.setStatus("Active");
        }
        Employee saved = employeeRepo.save(employee);
        return ResponseEntity.ok(saved);
    }
}