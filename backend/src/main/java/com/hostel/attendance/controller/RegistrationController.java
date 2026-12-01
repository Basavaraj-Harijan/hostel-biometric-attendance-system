package com.hostel.attendance.controller;

import com.hostel.attendance.model.Student;
import com.hostel.attendance.repository.StudentRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/students")
@CrossOrigin(origins = "*")
public class RegistrationController {

    private final StudentRepository studentRepo;

    public RegistrationController(StudentRepository studentRepo) {
        this.studentRepo = studentRepo;
    }

    // 1. ಎಲ್ಲಾ ವಿದ್ಯಾರ್ಥಿಗಳ ಲಿಸ್ಟ್ ತರುವುದು (Dashboard & Registration List ಗಾಗಿ)
    @GetMapping
    public List<Student> getAllStudents() {
        return studentRepo.findAll();
    }

    // 2. ಒಬ್ಬ ವಿದ್ಯಾರ್ಥಿಯ ವಿವರವನ್ನು ID ಮೂಲಕ ಪಡೆಯುವುದು
    @GetMapping("/{id}")
    public ResponseEntity<?> getStudentById(@PathVariable Long id) {
        return studentRepo.findById(id)
                .<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElse(ResponseEntity.status(404).body(Map.of("message", "Student not found with ID: " + id)));
    }

    // 3. ಹೊಸ ವಿದ್ಯಾರ್ಥಿಯನ್ನು 1, 2, 3... Auto-Increment ID ಯೊಂದಿಗೆ ಸೇವ್ ಮಾಡುವುದು
    @PostMapping
    public ResponseEntity<Student> registerStudent(@RequestBody Student student) {
        student.setId(null); // MySQL ತಾನಾಗಿಯೇ 1, 2, 3... Auto-Increment ID ಕೊಡುತ್ತದೆ
        if (student.getStatus() == null || student.getStatus().isEmpty()) {
            student.setStatus("Active");
        }
        Student saved = studentRepo.save(student);
        return ResponseEntity.ok(saved);
    }

    // 4. ವಿದ್ಯಾರ್ಥಿಯ ರೂಮ್/ಫೋನ್/ಸ್ಟೇಟಸ್ ಅಪ್‌ಡೇಟ್ ಮಾಡುವುದು
    @PutMapping("/{id}")
    public ResponseEntity<?> updateStudent(@PathVariable Long id, @RequestBody Student updated) {
        return studentRepo.findById(id).map(existing -> {
            if (updated.getName() != null) existing.setName(updated.getName());
            if (updated.getCourse() != null) existing.setCourse(updated.getCourse());
            if (updated.getRoom() != null) existing.setRoom(updated.getRoom());
            if (updated.getPhone() != null) existing.setPhone(updated.getPhone());
            if (updated.getStatus() != null) existing.setStatus(updated.getStatus());
            return ResponseEntity.ok(studentRepo.save(existing));
        }).orElse(ResponseEntity.status(404).body(Map.of("message", "Student not found")));
    }

    // 5. ವಿದ್ಯಾರ್ಥಿಯನ್ನು ಡಿಲೀಟ್ ಮಾಡುವುದು
    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteStudent(@PathVariable Long id) {
        if (!studentRepo.existsById(id)) {
            return ResponseEntity.status(404).body(Map.of("message", "Student not found"));
        }
        studentRepo.deleteById(id);
        return ResponseEntity.ok(Map.of("message", "Student deleted successfully"));
    }
}