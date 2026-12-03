package com.hostel.attendance.controller;

import com.hostel.attendance.model.Employee;
import com.hostel.attendance.repository.EmployeeRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.transaction.Transactional;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/employees")
@CrossOrigin(origins = "*")
public class EmployeeController {

    private final EmployeeRepository employeeRepo;

    @PersistenceContext
    private EntityManager entityManager;

    public EmployeeController(EmployeeRepository employeeRepo) {
        this.employeeRepo = employeeRepo;
    }

    @GetMapping
    public List<Employee> getAllEmployees() {
        return employeeRepo.findAll();
    }

    @PostMapping
    @Transactional
    public ResponseEntity<Employee> registerEmployee(@RequestBody Employee employee) {
        reindexAllEmployees();

        employee.setId(null);
        if (employee.getStatus() == null || employee.getStatus().isEmpty()) {
            employee.setStatus("Active");
        }
        Employee saved = employeeRepo.saveAndFlush(employee);
        return ResponseEntity.ok(saved);
    }

    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<?> deleteEmployee(@PathVariable Long id) {
        if (!employeeRepo.existsById(id)) {
            return ResponseEntity.status(404).body(Map.of("message", "Employee not found"));
        }

        entityManager.createNativeQuery("DELETE FROM employees WHERE id = :id")
                .setParameter("id", id)
                .executeUpdate();
        entityManager.clear();

        reindexAllEmployees();

        return ResponseEntity.ok(Map.of("message", "Employee removed and remaining IDs reordered 1, 2, 3..."));
    }

    private void reindexAllEmployees() {
        @SuppressWarnings("unchecked")
        List<Number> currentIds = entityManager
                .createNativeQuery("SELECT id FROM employees ORDER BY id ASC")
                .getResultList();

        long expectedId = 1L;
        for (Number rawId : currentIds) {
            long oldId = rawId.longValue();
            if (oldId != expectedId) {
                entityManager.createNativeQuery("UPDATE employees SET id = :newId WHERE id = :oldId")
                        .setParameter("newId", expectedId)
                        .setParameter("oldId", oldId)
                        .executeUpdate();

                entityManager.createNativeQuery("UPDATE attendance_records SET person_id = :newId WHERE person_id = :oldId")
                        .setParameter("newId", "EMP_" + expectedId)
                        .setParameter("oldId", "EMP_" + oldId)
                        .executeUpdate();
            }
            expectedId++;
        }

        entityManager.createNativeQuery("ALTER TABLE employees AUTO_INCREMENT = 1").executeUpdate();
        entityManager.clear();
    }
}