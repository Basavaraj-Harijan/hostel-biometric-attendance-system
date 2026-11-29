package com.hostel.attendance.controller;

import com.hostel.attendance.model.Student;
import com.hostel.attendance.repository.StudentRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/students")
@CrossOrigin(origins = "*")
public class RegistrationController {

    private final StudentRepository studentRepo;

    public RegistrationController(StudentRepository studentRepo) {
        this.studentRepo = studentRepo;
    }

    @GetMapping
    public List<Student> getAllStudents() {
        return studentRepo.findAll();
    }

    @PostMapping
    public ResponseEntity<Student> registerStudent(@RequestBody Student student) {
        student.setId(null); // MySQL ತಾನಾಗಿಯೇ 1, 2, 3... Auto-Increment ಕೊಡುತ್ತದೆ
        if (student.getStatus() == null || student.getStatus().isEmpty()) {
            student.setStatus("Active");
        }
        Student saved = studentRepo.save(student);
        return ResponseEntity.ok(saved);
    }
}