package com.hostel.attendance.controller;

import com.hostel.attendance.model.Student;
import com.hostel.attendance.repository.StudentRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.transaction.Transactional;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/students")
@CrossOrigin(origins = "*")
public class RegistrationController {

    private final StudentRepository studentRepo;

    @PersistenceContext
    private EntityManager entityManager;

    public RegistrationController(StudentRepository studentRepo) {
        this.studentRepo = studentRepo;
    }

    @GetMapping
    public List<Student> getAllStudents() {
        return studentRepo.findAll();
    }

    @PostMapping
    @Transactional
    public ResponseEntity<Student> registerStudent(@RequestBody Student student) {
        reindexAllStudents();

        student.setId(null);
        if (student.getStatus() == null || student.getStatus().isEmpty()) {
            student.setStatus("Active");
        }
        Student saved = studentRepo.saveAndFlush(student);
        return ResponseEntity.ok(saved);
    }

    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<?> deleteStudent(@PathVariable Long id) {
        if (!studentRepo.existsById(id)) {
            return ResponseEntity.status(404).body(Map.of("message", "Student not found"));
        }

        entityManager.createNativeQuery("DELETE FROM students WHERE id = :id")
                .setParameter("id", id)
                .executeUpdate();
        entityManager.clear();

        reindexAllStudents();

        return ResponseEntity.ok(Map.of("message", "Student removed and remaining IDs reordered 1, 2, 3..."));
    }

    private void reindexAllStudents() {
        @SuppressWarnings("unchecked")
        List<Number> currentIds = entityManager
                .createNativeQuery("SELECT id FROM students ORDER BY id ASC")
                .getResultList();

        long expectedId = 1L;
        for (Number rawId : currentIds) {
            long oldId = rawId.longValue();
            if (oldId != expectedId) {
                entityManager.createNativeQuery("UPDATE students SET id = :newId WHERE id = :oldId")
                        .setParameter("newId", expectedId)
                        .setParameter("oldId", oldId)
                        .executeUpdate();

                entityManager.createNativeQuery("UPDATE attendance_records SET person_id = :newId WHERE person_id = :oldId")
                        .setParameter("newId", String.valueOf(expectedId))
                        .setParameter("oldId", String.valueOf(oldId))
                        .executeUpdate();
            }
            expectedId++;
        }

        entityManager.createNativeQuery("ALTER TABLE students AUTO_INCREMENT = 1").executeUpdate();
        entityManager.clear();
    }
}