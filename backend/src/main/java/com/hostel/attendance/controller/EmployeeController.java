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
        long count = employeeRepo.count();
        entityManager.createNativeQuery("ALTER TABLE employees AUTO_INCREMENT = " + (count + 1)).executeUpdate();
        employee.setId(null);
        if (employee.getStatus() == null || employee.getStatus().isEmpty()) {
            employee.setStatus("Active");
        }
        Employee saved = employeeRepo.save(employee);
        return ResponseEntity.ok(saved);
    }

    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<?> deleteEmployee(@PathVariable Long id) {
        if (!employeeRepo.existsById(id)) {
            return ResponseEntity.status(404).body(Map.of("message", "Employee not found"));
        }

        // 1. ಸಿಬ್ಬಂದಿಯನ್ನು ಡಿಲೀಟ್ ಮಾಡುವುದು
        employeeRepo.deleteById(id);
        entityManager.flush();

        // 2. ಡಿಲೀಟ್ ಆದ ನಂಬರ್ ಗಿಂತ ದೊಡ್ಡ ID ಗಳನ್ನು 1 ಕಡಿಮೆ ಮಾಡುವುದು (EMP_4 -> EMP_3)
        List<Employee> higherEmployees = employeeRepo.findAll().stream()
                .filter(e -> e.getId() > id)
                .sorted((a, b) -> Long.compare(a.getId(), b.getId()))
                .toList();

        for (Employee e : higherEmployees) {
            Long oldId = e.getId();
            Long newId = oldId - 1;
            entityManager.createNativeQuery("UPDATE employees SET id = :newId WHERE id = :oldId")
                    .setParameter("newId", newId)
                    .setParameter("oldId", oldId)
                    .executeUpdate();
            entityManager.createNativeQuery("UPDATE attendance_records SET person_id = :newId WHERE person_id = :oldId")
                    .setParameter("newId", "EMP_" + newId)
                    .setParameter("oldId", "EMP_" + oldId)
                    .executeUpdate();
        }

        // 3. ಮುಂದಿನ ಹೊಸ ಎಂಟ್ರಿಗೆ AUTO_INCREMENT ಸರಿಪಡಿಸುವುದು
        long newCount = employeeRepo.count();
        entityManager.createNativeQuery("ALTER TABLE employees AUTO_INCREMENT = " + (newCount + 1)).executeUpdate();

        return ResponseEntity.ok(Map.of("message", "Employee deleted and IDs reordered sequentially"));
    }
}