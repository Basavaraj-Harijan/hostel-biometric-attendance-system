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
        long count = studentRepo.count();
        entityManager.createNativeQuery("ALTER TABLE students AUTO_INCREMENT = " + (count + 1)).executeUpdate();
        student.setId(null);
        if (student.getStatus() == null || student.getStatus().isEmpty()) {
            student.setStatus("Active");
        }
        Student saved = studentRepo.save(student);
        return ResponseEntity.ok(saved);
    }

    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<?> deleteStudent(@PathVariable Long id) {
        if (!studentRepo.existsById(id)) {
            return ResponseEntity.status(404).body(Map.of("message", "Student not found"));
        }

        // 1. ವಿದ್ಯಾರ್ಥಿಯನ್ನು ಡಿಲೀಟ್ ಮಾಡುವುದು
        studentRepo.deleteById(id);
        entityManager.flush();

        // 2. ಡಿಲೀಟ್ ಆದ ನಂಬರ್ ಗಿಂತ ದೊಡ್ಡ ID ಗಳನ್ನು 1 ಕಡಿಮೆ ಮಾಡುವುದು (ಉದಾ: 4 -> 3)
        List<Student> higherStudents = studentRepo.findAll().stream()
                .filter(s -> s.getId() > id)
                .sorted((a, b) -> Long.compare(a.getId(), b.getId()))
                .toList();

        for (Student s : higherStudents) {
            Long oldId = s.getId();
            Long newId = oldId - 1;
            entityManager.createNativeQuery("UPDATE students SET id = :newId WHERE id = :oldId")
                    .setParameter("newId", newId)
                    .setParameter("oldId", oldId)
                    .executeUpdate();
            entityManager.createNativeQuery("UPDATE attendance_records SET person_id = :newId WHERE person_id = :oldId")
                    .setParameter("newId", String.valueOf(newId))
                    .setParameter("oldId", String.valueOf(oldId))
                    .executeUpdate();
        }

        // 3. ಮುಂದಿನ ಹೊಸ ಎಂಟ್ರಿಗೆ AUTO_INCREMENT ಸರಿಪಡಿಸುವುದು (1, 2, 3, 4...)
        long newCount = studentRepo.count();
        entityManager.createNativeQuery("ALTER TABLE students AUTO_INCREMENT = " + (newCount + 1)).executeUpdate();

        return ResponseEntity.ok(Map.of("message", "Student deleted and IDs reordered sequentially"));
    }
}